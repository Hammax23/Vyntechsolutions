import { promises as fs } from "fs";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canDownloadSeoFile } from "@/lib/portal/acl";
import { requirePortalApi } from "@/lib/portal/require";
import { writeSeoEvent } from "@/lib/seo/events";
import { resolveSeoFile } from "@/lib/seo/files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canDownloadSeoFile(auth.session.role)) {
    return NextResponse.json({ error: "You cannot download this file." }, { status: 403 });
  }

  const kind = request.nextUrl.searchParams.get("kind") || "deliverable";
  if (kind === "review") {
    const review = await prisma.seoReviewRequest.findFirst({
      where: {
        id: params.id,
        status: { in: ["published", "decided"] },
        engagement: { orgId: auth.session.orgId },
      },
    });
    if (!review?.storagePath || !review.fileName) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    return sendFile({
      storagePath: review.storagePath,
      fileName: review.fileName,
      mimeType: review.mimeType || "application/octet-stream",
      engagementId: review.engagementId,
      itemId: review.id,
      actorId: auth.session.sub,
    });
  }
  if (kind === "report") {
    const report = await prisma.seoReport.findFirst({
      where: {
        id: params.id,
        status: "published",
        engagement: { orgId: auth.session.orgId },
      },
    });
    if (!report?.pdfStoragePath || !report.pdfFileName) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    return sendFile({
      storagePath: report.pdfStoragePath,
      fileName: report.pdfFileName,
      mimeType: report.pdfMimeType || "application/pdf",
      engagementId: report.engagementId,
      itemId: report.id,
      actorId: auth.session.sub,
    });
  }

  const file = await prisma.seoDeliverable.findFirst({
    where: {
      id: params.id,
      status: "published",
      engagement: { orgId: auth.session.orgId },
    },
  });
  if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });
  return sendFile({
    storagePath: file.storagePath,
    fileName: file.fileName,
    mimeType: file.mimeType,
    engagementId: file.engagementId,
    itemId: file.id,
    actorId: auth.session.sub,
  });
}

async function sendFile(opts: {
  storagePath: string;
  fileName: string;
  mimeType: string;
  engagementId: string;
  itemId: string;
  actorId: string;
}) {
  const absolute = resolveSeoFile(opts.storagePath);
  if (!absolute) return NextResponse.json({ error: "File not found." }, { status: 404 });
  try {
    const bytes = await fs.readFile(absolute);
    await writeSeoEvent({
      engagementId: opts.engagementId,
      itemType: "file",
      itemId: opts.itemId,
      action: "downloaded",
      actorType: "customer",
      actorId: opts.actorId,
    });
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": opts.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${opts.fileName.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "File could not be downloaded." }, { status: 404 });
  }
}
