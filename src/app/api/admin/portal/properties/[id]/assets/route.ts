import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { writePortalAudit } from "@/lib/portal/audit";
import { savePortalFile } from "@/lib/portal/files";
import { assetAllowedByCapability } from "@/lib/portal/ownership";

const MAX_HANDOVER_BYTES = 50 * 1024 * 1024;

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const KINDS = new Set(["files", "source", "database", "backup", "receipt", "other"]);

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const property = await prisma.customerProperty.findUnique({ where: { id: params.id } });
  if (!property) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const form = await request.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") || "files");
  if (!(file instanceof File) || !KINDS.has(kind)) {
    return NextResponse.json({ error: "Choose a file and a package type." }, { status: 400 });
  }
  if (!assetAllowedByCapability(kind, property)) {
    return NextResponse.json({ error: "This platform does not provide that export." }, { status: 400 });
  }
  if (file.size > MAX_HANDOVER_BYTES) {
    return NextResponse.json({ error: "Handover files must be 50 MB or smaller." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const saved = await savePortalFile({ propertyId: property.id, fileName: file.name, bytes });
  const asset = await prisma.customerHandoverAsset.create({
    data: {
      propertyId: property.id,
      kind,
      fileName: file.name,
      storagePath: saved.storagePath,
      mimeType: file.type || "application/octet-stream",
      byteSize: saved.byteSize,
      checksum: saved.checksum,
      availableBeforeOwnership: false,
      uploadedBy: auth.session.sub,
    },
  });
  await writePortalAudit({
    orgId: property.orgId,
    propertyId: property.id,
    actorType: "staff",
    actorId: auth.session.sub,
    action: "handover_file_uploaded",
    meta: { assetId: asset.id, kind },
  });
  return NextResponse.json({ asset });
}
