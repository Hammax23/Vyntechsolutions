import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/workflow-auth";
import { isSeoItemType } from "@/lib/seo/constants";
import { loadWorkflowSeoDesk, saveLeadItem, saveLeadKeywords, submitLeadItem } from "@/lib/seo/items";
import { MAX_SEO_FILE_BYTES, saveSeoFile } from "@/lib/seo/files";
import { attachReportPdf } from "@/lib/seo/items";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function leadOnly(role: string) {
  return role === "team_lead";
}

export async function GET() {
  const me = await requireStaff();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!leadOnly(me.role)) {
    return NextResponse.json({ engagements: [], notices: [], role: me.role });
  }
  try {
    const desk = await loadWorkflowSeoDesk(me.id);
    return NextResponse.json({ ...desk, role: me.role });
  } catch (error) {
    console.error("workflow seo GET", error);
    return NextResponse.json({ error: "SEO desk could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const me = await requireStaff();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!leadOnly(me.role)) {
    return NextResponse.json({ error: "Only a Team Lead can prepare client SEO updates." }, { status: 403 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const action = String(form.get("action") || "");
      const engagementId = String(form.get("engagementId") || "");
      const file = form.get("file");
      if (!(file instanceof File) || file.size < 1) {
        return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
      }
      if (file.size > MAX_SEO_FILE_BYTES) {
        return NextResponse.json({ error: "File is larger than 15 MB." }, { status: 400 });
      }
      const engagement = await prisma.seoEngagement.findFirst({
        where: { id: engagementId, teamLeadId: me.id },
      });
      if (!engagement) return NextResponse.json({ error: "This SEO engagement is not assigned to you." }, { status: 403 });
      const bytes = Buffer.from(await file.arrayBuffer());
      const saved = await saveSeoFile({ engagementId, fileName: file.name, bytes });

      if (action === "report_pdf") {
        const reportId = String(form.get("reportId") || "");
        const result = await attachReportPdf({
          staffId: me.id,
          reportId,
          fileName: saved.fileName,
          storagePath: saved.storagePath,
          mimeType: file.type || "application/pdf",
          byteSize: saved.byteSize,
        });
        if (!result || "error" in result) return NextResponse.json({ error: result?.error || "PDF could not be saved." }, { status: result?.status || 400 });
        return NextResponse.json(result);
      }

      const result = await saveLeadItem({
        staffId: me.id,
        engagementId,
        type: "deliverable",
        payload: {
          title: String(form.get("title") || file.name),
          kind: String(form.get("kind") || "other"),
          month: String(form.get("month") || ""),
          fileName: saved.fileName,
          storagePath: saved.storagePath,
          mimeType: file.type || "application/octet-stream",
          byteSize: saved.byteSize,
        },
      });
      if (!result || "error" in result) return NextResponse.json({ error: result?.error || "File could not be saved." }, { status: result?.status || 400 });
      return NextResponse.json(result);
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body.action || "save");
    const engagementId = String(body.engagementId || "");
    const type = String(body.type || "");

    if (action === "keywords") {
      const result = await saveLeadKeywords({
        staffId: me.id,
        engagementId,
        month: String(body.month || ""),
        keywords: Array.isArray(body.keywords) ? body.keywords : [],
      });
      if (!result || "error" in result) return NextResponse.json({ error: result?.error || "Keywords could not be saved." }, { status: result?.status || 400 });
      return NextResponse.json(result);
    }

    if (!isSeoItemType(type)) {
      return NextResponse.json({ error: "Unknown SEO item." }, { status: 400 });
    }

    if (action === "submit") {
      const result = await submitLeadItem({
        staffId: me.id,
        engagementId,
        type,
        id: String(body.id || ""),
      });
      if (!result || "error" in result) return NextResponse.json({ error: result?.error || "Submit failed." }, { status: result?.status || 400 });
      return NextResponse.json(result);
    }

    const result = await saveLeadItem({
      staffId: me.id,
      engagementId,
      type,
      payload: body,
    });
    if (!result || "error" in result) return NextResponse.json({ error: result?.error || "SEO update could not be saved." }, { status: result?.status || 400 });
    return NextResponse.json(result);
  } catch (error) {
    console.error("workflow seo POST", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "SEO update could not be saved." }, { status: 500 });
  }
}
