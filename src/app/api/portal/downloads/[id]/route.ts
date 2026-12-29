import { promises as fs } from "fs";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canDownloadOwnedPackage } from "@/lib/portal/acl";
import { assetAllowedByCapability } from "@/lib/portal/ownership";
import { writePortalAudit } from "@/lib/portal/audit";
import { signDownloadToken, verifyDownloadToken } from "@/lib/portal/crypto";
import { resolvePortalFile } from "@/lib/portal/files";
import { verifyCustomerMfa } from "@/lib/portal/mfa";
import { allowPortalRate, portalRequestIp } from "@/lib/portal/rate-limit";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!allowPortalRate(`download:${auth.session.sub}:${portalRequestIp(request)}`, 20, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many download requests. Try again later." }, { status: 429 });
  }
  const body = await request.json().catch(() => ({}));
  const asset = await loadAsset(params.id, auth.session.orgId);
  if (!asset) return NextResponse.json({ error: "File not found." }, { status: 404 });

  const allowed = canAccessAsset(auth.session.role, asset);
  if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: 403 });

  if (asset.kind !== "client_upload") {
    const code = String(body.code || "");
    const mfaOk = await verifyCustomerMfa(auth.session.sub, code);
    if (!mfaOk) {
      return NextResponse.json({ error: "Enter the security code sent to your email." }, { status: 401 });
    }
  }

  const exp = Math.floor(Date.now() / 1000) + 5 * 60;
  const token = signDownloadToken(asset.id, auth.session.sub, exp);
  await writePortalAudit({
    orgId: auth.session.orgId,
    propertyId: asset.propertyId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "download_prepared",
    meta: { assetId: asset.id, kind: asset.kind },
  });
  return NextResponse.json({ url: `/api/portal/downloads/${asset.id}?token=${encodeURIComponent(token)}` });
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  const asset = await loadAsset(params.id, auth.session.orgId);
  if (!asset) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const allowed = canAccessAsset(auth.session.role, asset);
  if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: 403 });
  const token = request.nextUrl.searchParams.get("token");
  if (!verifyDownloadToken(token, asset.id, auth.session.sub)) {
    return NextResponse.json({ error: "This download link has expired." }, { status: 401 });
  }
  const absolute = resolvePortalFile(asset.storagePath);
  if (!absolute) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const bytes = await fs.readFile(absolute);
  await writePortalAudit({
    orgId: auth.session.orgId,
    propertyId: asset.propertyId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "download",
    meta: { assetId: asset.id, kind: asset.kind },
  });
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": asset.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${asset.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "no-store",
    },
  });
}

async function loadAsset(id: string, orgId: string) {
  return prisma.customerHandoverAsset.findFirst({
    where: { id, property: { orgId } },
    include: { property: true },
  });
}

function canAccessAsset(
  role: Parameters<typeof canDownloadOwnedPackage>[0],
  asset: {
    kind: string;
    availableBeforeOwnership: boolean;
    property: {
      ownershipStatus: string;
      capSourceExport: boolean;
      capDatabaseExport: boolean;
      capMailboxExport: boolean;
    };
  }
): { ok: true } | { ok: false; error: string } {
  if (asset.kind === "client_upload" || asset.availableBeforeOwnership) return { ok: true };
  if (asset.property.ownershipStatus !== "owned") {
    return { ok: false, error: "Available after full payment and handover." };
  }
  if (!assetAllowedByCapability(asset.kind, asset.property)) {
    return { ok: false, error: "This platform does not provide that export." };
  }
  if (!canDownloadOwnedPackage(role)) {
    return { ok: false, error: "Only the account owner can download this package." };
  }
  return { ok: true };
}
