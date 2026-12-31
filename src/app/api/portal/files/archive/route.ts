import { promises as fs } from "fs";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canDownloadSeoFile } from "@/lib/portal/acl";
import { resolvePortalFile } from "@/lib/portal/files";
import { requirePortalApi } from "@/lib/portal/require";
import { zipStore } from "@/lib/portal/zip";
import { resolveSeoFile } from "@/lib/seo/files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  const files: Array<{ name: string; data: Buffer }> = [];
  const uploads = await prisma.customerHandoverAsset.findMany({
    where: { property: { orgId: auth.session.orgId }, kind: "client_upload" },
  });
  for (const asset of uploads) {
    const absolute = resolvePortalFile(asset.storagePath);
    if (!absolute) continue;
    try {
      files.push({ name: `uploads/${asset.fileName}`, data: await fs.readFile(absolute) });
    } catch {
      /* skip missing files */
    }
  }
  if (canDownloadSeoFile(auth.session.role)) {
    const reports = await prisma.seoReport.findMany({
      where: { status: "published", engagement: { orgId: auth.session.orgId }, pdfStoragePath: { not: null } },
    });
    for (const report of reports) {
      if (!report.pdfStoragePath || !report.pdfFileName) continue;
      const absolute = resolveSeoFile(report.pdfStoragePath);
      if (!absolute) continue;
      try {
        files.push({ name: `reports/${report.pdfFileName}`, data: await fs.readFile(absolute) });
      } catch {
        /* skip missing files */
      }
    }
    const deliverables = await prisma.seoDeliverable.findMany({
      where: { status: "published", engagement: { orgId: auth.session.orgId } },
    });
    for (const file of deliverables) {
      const absolute = resolveSeoFile(file.storagePath);
      if (!absolute) continue;
      try {
        files.push({ name: `reports/${file.fileName}`, data: await fs.readFile(absolute) });
      } catch {
        /* skip missing files */
      }
    }
  }
  if (files.length === 0) {
    return NextResponse.json({ error: "No files are available to download." }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(zipStore(files)), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="vyntech-portal-files.zip"',
      "Cache-Control": "no-store",
    },
  });
}
