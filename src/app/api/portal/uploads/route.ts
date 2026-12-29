import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canUploadClientFiles } from "@/lib/portal/acl";
import { writePortalAudit } from "@/lib/portal/audit";
import { MAX_PORTAL_FILE_BYTES, savePortalFile } from "@/lib/portal/files";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canUploadClientFiles(auth.session.role)) {
    return NextResponse.json({ error: "Your role cannot upload files." }, { status: 403 });
  }
  const form = await request.formData();
  const propertyId = String(form.get("propertyId") || "");
  const file = form.get("file");
  if (!propertyId || !(file instanceof File)) {
    return NextResponse.json({ error: "Choose a website and a file." }, { status: 400 });
  }
  if (file.size > MAX_PORTAL_FILE_BYTES) {
    return NextResponse.json({ error: "Files must be 15 MB or smaller." }, { status: 400 });
  }
  const property = await prisma.customerProperty.findFirst({
    where: { id: propertyId, orgId: auth.session.orgId },
  });
  if (!property) return NextResponse.json({ error: "Website not found." }, { status: 404 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const saved = await savePortalFile({ propertyId, fileName: file.name, bytes });
  const asset = await prisma.customerHandoverAsset.create({
    data: {
      propertyId,
      kind: "client_upload",
      fileName: file.name,
      storagePath: saved.storagePath,
      mimeType: file.type || "application/octet-stream",
      byteSize: saved.byteSize,
      checksum: saved.checksum,
      availableBeforeOwnership: true,
      uploadedBy: auth.session.sub,
    },
  });
  await writePortalAudit({
    orgId: auth.session.orgId,
    propertyId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "client_file_uploaded",
    meta: { assetId: asset.id },
  });
  return NextResponse.json({ asset: { id: asset.id, fileName: asset.fileName } });
}
