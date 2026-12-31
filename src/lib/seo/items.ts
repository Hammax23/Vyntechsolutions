import prisma from "@/lib/prisma";
import { engagementAcceptsDelivery, isMonthKey, isSeoItemType, type SeoItemType } from "@/lib/seo/constants";
import { writeSeoEvent, writeSeoNotice } from "@/lib/seo/events";
import { parseEmailPrefs, type PortalEmailPrefs } from "@/lib/portal/prefs";
import { sendSeoPublishedEmail } from "@/lib/seo/mail";

type Actor = { type: "staff" | "admin"; id: string };

function jsonError(message: string, status = 400) {
  return { error: message, status };
}

export async function loadWorkflowSeoDesk(staffId: string) {
  const engagements = await prisma.seoEngagement.findMany({
    where: { teamLeadId: staffId },
    orderBy: { updatedAt: "desc" },
    include: {
      property: { select: { id: true, name: true } },
      org: { select: { id: true, name: true, status: true } },
      members: { include: { staffUser: { select: { id: true, name: true, email: true, isActive: true } } } },
      reports: { orderBy: [{ month: "desc" }, { version: "desc" }] },
      progressNotes: { orderBy: { createdAt: "desc" }, take: 20 },
      keywords: { orderBy: [{ month: "desc" }, { keyword: "asc" }] },
      reviews: { orderBy: { createdAt: "desc" }, take: 20 },
      deliverables: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  const boardIds = engagements.map((item) => item.workflowProjectId);
  const completedTasks = boardIds.length
    ? await prisma.workflowTask.findMany({
        where: { projectId: { in: boardIds }, status: "done" },
        orderBy: { workDate: "desc" },
        take: 80,
        select: { id: true, title: true, workDate: true, projectId: true },
      })
    : [];
  const notices = await prisma.seoNotice.findMany({
    where: { audience: "staff", staffUserId: staffId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return {
    engagements: engagements.map((engagement) => ({
      ...engagement,
      completedTasks: completedTasks
        .filter((task) => task.projectId === engagement.workflowProjectId)
        .map((task) => ({
          id: task.id,
          title: task.title,
          workDate: task.workDate,
        })),
    })),
    notices,
  };
}

async function requireLeadEngagement(staffId: string, engagementId: string) {
  const engagement = await prisma.seoEngagement.findFirst({
    where: { id: engagementId, teamLeadId: staffId },
  });
  if (!engagement) return { error: jsonError("This SEO engagement is not assigned to you.", 403) };
  return { engagement };
}

function requireOpenDelivery(status: string) {
  if (!engagementAcceptsDelivery(status)) {
    return jsonError("This SEO engagement is paused or ended. New client updates cannot be submitted.");
  }
  return null;
}

export async function saveLeadItem(opts: {
  staffId: string;
  engagementId: string;
  type: SeoItemType;
  payload: Record<string, unknown>;
}) {
  if (!isSeoItemType(opts.type)) return jsonError("Unknown SEO item.");
  const loaded = await requireLeadEngagement(opts.staffId, opts.engagementId);
  if ("error" in loaded) return loaded.error;
  const closed = requireOpenDelivery(loaded.engagement.retainerStatus);
  if (closed) return closed;

  if (opts.type === "report") return saveReport(loaded.engagement.id, opts.staffId, opts.payload);
  if (opts.type === "progress") return saveProgress(loaded.engagement.id, opts.staffId, opts.payload);
  if (opts.type === "review") return saveReview(loaded.engagement.id, opts.staffId, opts.payload);
  return saveDeliverable(loaded.engagement.id, opts.staffId, opts.payload);
}

async function saveReport(engagementId: string, staffId: string, payload: Record<string, unknown>) {
  const month = String(payload.month || "").trim();
  const summary = String(payload.summary || "").trim();
  const workCompleted = String(payload.workCompleted || "").trim();
  const nextMonthPlan = String(payload.nextMonthPlan || "").trim();
  if (!isMonthKey(month)) return jsonError("Select a report month.");
  if (!summary) return jsonError("Add a client-safe summary before saving.");
  if (!workCompleted) return jsonError("Add the work completed this month.");

  const latest = await prisma.seoReport.findFirst({
    where: { engagementId, month },
    orderBy: { version: "desc" },
  });
  if (latest && latest.status === "submitted") {
    return jsonError("This month already has a submitted report waiting for Admin.");
  }

  const kpiSnapshot = normalizeKpiSnapshot(payload.kpiSnapshot) ?? (latest?.kpiSnapshot as object | undefined);
  if (latest && (latest.status === "draft" || latest.status === "returned")) {
    const report = await prisma.seoReport.update({
      where: { id: latest.id },
      data: {
        summary,
        workCompleted,
        nextMonthPlan: nextMonthPlan || null,
        kpiSnapshot: kpiSnapshot as object | undefined,
        status: "draft",
        returnReason: latest.status === "returned" ? latest.returnReason : null,
        createdById: staffId,
      },
    });
    return { item: report };
  }

  const version = latest ? latest.version + 1 : 1;
  const report = await prisma.seoReport.create({
    data: {
      engagementId,
      month,
      version,
      summary,
      workCompleted,
      nextMonthPlan: nextMonthPlan || null,
      kpiSnapshot: (kpiSnapshot as object) || undefined,
      createdById: staffId,
    },
  });
  return { item: report };
}

async function saveProgress(engagementId: string, staffId: string, payload: Record<string, unknown>) {
  const month = String(payload.month || "").trim();
  const body = String(payload.body || "").trim();
  const id = String(payload.id || "").trim();
  if (!isMonthKey(month)) return jsonError("Select a month for this progress note.");
  if (!body) return jsonError("Write the client progress update.");

  if (id) {
    const existing = await prisma.seoProgressNote.findFirst({ where: { id, engagementId } });
    if (!existing) return jsonError("Progress note not found.", 404);
    if (existing.status === "submitted" || existing.status === "published") {
      return jsonError("Submitted progress cannot be edited until Admin returns it.");
    }
    const note = await prisma.seoProgressNote.update({
      where: { id },
      data: { month, body, status: "draft", createdById: staffId },
    });
    return { item: note };
  }

  const note = await prisma.seoProgressNote.create({
    data: { engagementId, month, body, createdById: staffId },
  });
  return { item: note };
}

async function saveReview(engagementId: string, staffId: string, payload: Record<string, unknown>) {
  const pageUrl = String(payload.pageUrl || "").trim();
  const proposedChange = String(payload.proposedChange || "").trim();
  const month = String(payload.month || "").trim();
  const id = String(payload.id || "").trim();
  if (!pageUrl) return jsonError("Add the page URL the customer should review.");
  if (!proposedChange) return jsonError("Describe the proposed change.");
  if (month && !isMonthKey(month)) return jsonError("Month must use YYYY-MM.");

  if (id) {
    const existing = await prisma.seoReviewRequest.findFirst({ where: { id, engagementId } });
    if (!existing) return jsonError("Review request not found.", 404);
    if (existing.status === "submitted" || existing.status === "published" || existing.status === "decided") {
      return jsonError("This review request cannot be edited now.");
    }
    const review = await prisma.seoReviewRequest.update({
      where: { id },
      data: { pageUrl, proposedChange, month: month || null, status: "draft", createdById: staffId },
    });
    return { item: review };
  }

  const review = await prisma.seoReviewRequest.create({
    data: {
      engagementId,
      pageUrl,
      proposedChange,
      month: month || null,
      createdById: staffId,
    },
  });
  return { item: review };
}

async function saveDeliverable(engagementId: string, staffId: string, payload: Record<string, unknown>) {
  const title = String(payload.title || "").trim();
  const kind = String(payload.kind || "other").trim() || "other";
  const month = String(payload.month || "").trim();
  const fileName = String(payload.fileName || "").trim();
  const storagePath = String(payload.storagePath || "").trim();
  const mimeType = String(payload.mimeType || "application/octet-stream");
  const byteSize = Number(payload.byteSize || 0);
  if (!title) return jsonError("Add a file title.");
  if (!fileName || !storagePath || !byteSize) return jsonError("Upload the deliverable file.");
  if (month && !isMonthKey(month)) return jsonError("Month must use YYYY-MM.");

  const item = await prisma.seoDeliverable.create({
    data: {
      engagementId,
      title,
      kind,
      month: month || null,
      fileName,
      storagePath,
      mimeType,
      byteSize,
      createdById: staffId,
    },
  });
  return { item };
}

export async function saveLeadKeywords(opts: {
  staffId: string;
  engagementId: string;
  month: string;
  keywords: Array<{ keyword: string; targetUrl?: string; market?: string; position?: number | null; asOfDate: string }>;
}) {
  const loaded = await requireLeadEngagement(opts.staffId, opts.engagementId);
  if ("error" in loaded) return loaded.error;
  const closed = requireOpenDelivery(loaded.engagement.retainerStatus);
  if (closed) return closed;
  if (!isMonthKey(opts.month)) return jsonError("Select a keyword month.");

  const published = await prisma.seoKeyword.count({
    where: { engagementId: opts.engagementId, month: opts.month, status: "published" },
  });
  const latestReport = await prisma.seoReport.findFirst({
    where: { engagementId: opts.engagementId, month: opts.month },
    orderBy: { version: "desc" },
  });
  const correctionOpen = latestReport?.status === "draft" || latestReport?.status === "returned";
  if (published > 0 && !correctionOpen) {
    return jsonError("Published keywords for this month stay locked. Save a correction report first to replace them.");
  }

  const rows = opts.keywords
    .map((item) => ({
      keyword: String(item.keyword || "").trim(),
      targetUrl: String(item.targetUrl || "").trim() || null,
      market: String(item.market || "").trim() || loaded.engagement.targetMarket,
      position:
        item.position === null || item.position === undefined || String(item.position).trim() === ""
          ? null
          : Number(item.position),
      asOfDate: new Date(item.asOfDate),
    }))
    .filter((item) => item.keyword);

  for (const row of rows) {
    if (Number.isNaN(row.asOfDate.getTime())) return jsonError("Each keyword needs an as-of date.");
    if (row.position !== null && (!Number.isFinite(row.position) || row.position < 1)) {
      return jsonError("Keyword position must be a positive number, or left blank if not recorded.");
    }
  }

  await prisma.$transaction([
    prisma.seoKeyword.deleteMany({ where: { engagementId: opts.engagementId, month: opts.month, status: "draft" } }),
    ...rows.map((row) =>
      prisma.seoKeyword.create({
        data: {
          engagementId: opts.engagementId,
          month: opts.month,
          keyword: row.keyword,
          targetUrl: row.targetUrl,
          market: row.market,
          position: row.position,
          asOfDate: row.asOfDate,
          source: "manual",
          status: "draft",
        },
      })
    ),
  ]);
  const keywords = await prisma.seoKeyword.findMany({
    where: { engagementId: opts.engagementId, month: opts.month },
    orderBy: { keyword: "asc" },
  });
  return { keywords };
}

export async function submitLeadItem(opts: {
  staffId: string;
  engagementId: string;
  type: SeoItemType;
  id: string;
}) {
  const loaded = await requireLeadEngagement(opts.staffId, opts.engagementId);
  if ("error" in loaded) return loaded.error;
  const closed = requireOpenDelivery(loaded.engagement.retainerStatus);
  if (closed) return closed;

  if (opts.type === "report") {
    const report = await prisma.seoReport.findFirst({ where: { id: opts.id, engagementId: opts.engagementId } });
    if (!report) return jsonError("Report not found.", 404);
    if (report.status === "submitted") return jsonError("This report is already waiting for Admin.");
    if (report.status === "published") return jsonError("This report is already published.");
    if (!report.summary.trim() || !report.workCompleted.trim()) {
      return jsonError("Add a summary and completed work before submitting.");
    }
    const updated = await prisma.seoReport.update({
      where: { id: report.id },
      data: { status: "submitted", submittedAt: new Date(), returnReason: null },
    });
    await afterSubmit(opts.engagementId, "report", report.id, opts.staffId, `Monthly report ${report.month} v${report.version}`);
    return { item: updated };
  }

  if (opts.type === "progress") {
    const note = await prisma.seoProgressNote.findFirst({ where: { id: opts.id, engagementId: opts.engagementId } });
    if (!note) return jsonError("Progress note not found.", 404);
    if (note.status === "submitted") return jsonError("This progress note is already waiting for Admin.");
    if (note.status === "published") return jsonError("This progress note is already published.");
    const updated = await prisma.seoProgressNote.update({
      where: { id: note.id },
      data: { status: "submitted", submittedAt: new Date(), returnReason: null },
    });
    await afterSubmit(opts.engagementId, "progress", note.id, opts.staffId, `Progress note ${note.month}`);
    return { item: updated };
  }

  if (opts.type === "review") {
    const review = await prisma.seoReviewRequest.findFirst({ where: { id: opts.id, engagementId: opts.engagementId } });
    if (!review) return jsonError("Review request not found.", 404);
    if (review.status === "submitted") return jsonError("This review request is already waiting for Admin.");
    if (review.status === "published" || review.status === "decided") return jsonError("This review request is already with the customer.");
    const updated = await prisma.seoReviewRequest.update({
      where: { id: review.id },
      data: { status: "submitted", submittedAt: new Date(), returnReason: null },
    });
    await afterSubmit(opts.engagementId, "review", review.id, opts.staffId, `Review request for ${review.pageUrl}`);
    return { item: updated };
  }

  const file = await prisma.seoDeliverable.findFirst({ where: { id: opts.id, engagementId: opts.engagementId } });
  if (!file) return jsonError("Deliverable not found.", 404);
  if (file.status === "submitted") return jsonError("This file is already waiting for Admin.");
  if (file.status === "published") return jsonError("This file is already published.");
  const updated = await prisma.seoDeliverable.update({
    where: { id: file.id },
    data: { status: "submitted", submittedAt: new Date(), returnReason: null },
  });
  await afterSubmit(opts.engagementId, "deliverable", file.id, opts.staffId, file.title);
  return { item: updated };
}

async function afterSubmit(engagementId: string, itemType: string, itemId: string, staffId: string, label: string) {
  await writeSeoEvent({
    engagementId,
    itemType,
    itemId,
    action: "submitted",
    actorType: "staff",
    actorId: staffId,
  });
  await writeSeoNotice({
    engagementId,
    audience: "staff",
    staffUserId: staffId,
    title: "Submitted to Admin",
    body: `${label} is waiting for Admin approval. The customer cannot see it yet.`,
  });
  await writeSeoNotice({
    engagementId,
    audience: "admin",
    title: "SEO item waiting for approval",
    body: label,
  });
}

export async function attachReportPdf(opts: {
  staffId: string;
  reportId: string;
  fileName: string;
  storagePath: string;
  mimeType: string;
  byteSize: number;
}) {
  const report = await prisma.seoReport.findUnique({
    where: { id: opts.reportId },
    include: { engagement: true },
  });
  if (!report || report.engagement.teamLeadId !== opts.staffId) return jsonError("Report not found.", 404);
  if (report.status === "submitted" || report.status === "published") {
    return jsonError("PDF cannot be changed after submit.");
  }
  const updated = await prisma.seoReport.update({
    where: { id: report.id },
    data: {
      pdfFileName: opts.fileName,
      pdfStoragePath: opts.storagePath,
      pdfMimeType: opts.mimeType,
      pdfByteSize: opts.byteSize,
    },
  });
  return { item: updated };
}

function normalizeKpiSnapshot(value: unknown): Array<{ label: string; value: string; asOfDate: string }> | null {
  if (!Array.isArray(value)) return null;
  const rows = value
    .map((item) => {
      const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      return {
        label: String(row.label || "").trim(),
        value: String(row.value || "").trim() || "Not recorded",
        asOfDate: String(row.asOfDate || "").trim(),
      };
    })
    .filter((item) => item.label && item.asOfDate);
  return rows.length ? rows : null;
}

export async function loadAdminSeoQueue() {
  const [reports, progress, reviews, deliverables, notices, engagements, keywords, events] = await Promise.all([
    prisma.seoReport.findMany({
      where: { status: { in: ["submitted", "published"] } },
      orderBy: { updatedAt: "desc" },
      include: { engagement: { include: { org: { select: { name: true } }, property: { select: { name: true } }, teamLead: { select: { name: true } } } } },
    }),
    prisma.seoProgressNote.findMany({
      where: { status: { in: ["submitted", "published"] } },
      orderBy: { updatedAt: "desc" },
      include: { engagement: { include: { org: { select: { name: true } }, property: { select: { name: true } }, teamLead: { select: { name: true } } } } },
    }),
    prisma.seoReviewRequest.findMany({
      where: { status: { in: ["submitted", "published", "decided"] } },
      orderBy: { updatedAt: "desc" },
      include: { engagement: { include: { org: { select: { name: true } }, property: { select: { name: true } }, teamLead: { select: { name: true } } } } },
    }),
    prisma.seoDeliverable.findMany({
      where: { status: { in: ["submitted", "published"] } },
      orderBy: { updatedAt: "desc" },
      include: { engagement: { include: { org: { select: { name: true } }, property: { select: { name: true } }, teamLead: { select: { name: true } } } } },
    }),
    prisma.seoNotice.findMany({
      where: { audience: "admin" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.seoEngagement.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        org: { select: { id: true, name: true, status: true } },
        property: { select: { id: true, name: true, serviceType: true } },
        teamLead: { select: { id: true, name: true, email: true, isActive: true } },
        members: { include: { staffUser: { select: { id: true, name: true, email: true } } } },
      },
    }),
    prisma.seoKeyword.findMany({
      orderBy: [{ month: "desc" }, { keyword: "asc" }],
    }),
    prisma.seoReportEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
      include: { engagement: { include: { org: { select: { name: true } }, property: { select: { name: true } } } } },
    }),
  ]);
  return { reports, progress, reviews, deliverables, notices, engagements, keywords, events };
}

export async function adminSeoAction(opts: {
  actorId: string;
  isOwner: boolean;
  action: "publish" | "return" | "unpublish";
  type: SeoItemType;
  id: string;
  reason?: string;
}) {
  if (!opts.isOwner) return jsonError("Only the owner can approve, return, or unpublish SEO items.", 403);
  if ((opts.action === "return" || opts.action === "unpublish") && !String(opts.reason || "").trim()) {
    return jsonError("Add a reason.");
  }

  if (opts.type === "report") return actOnReport(opts);
  if (opts.type === "progress") return actOnProgress(opts);
  if (opts.type === "review") return actOnReview(opts);
  return actOnDeliverable(opts);
}

async function actOnReport(opts: { actorId: string; action: string; id: string; reason?: string }) {
  const report = await prisma.seoReport.findUnique({
    where: { id: opts.id },
    include: { engagement: { include: { org: true, property: true, teamLead: true } } },
  });
  if (!report) return jsonError("Report not found.", 404);

  if (opts.action === "return") {
    if (report.status !== "submitted") return jsonError("Only a submitted report can be returned.");
    const updated = await prisma.seoReport.update({
      where: { id: report.id },
      data: { status: "returned", returnReason: String(opts.reason).trim() },
    });
    await notifyLead(report.engagement, "Report returned", String(opts.reason).trim(), opts.actorId, "report", report.id, "returned");
    return { item: updated };
  }

  if (opts.action === "unpublish") {
    if (report.status !== "published") return jsonError("Only a published report can be unpublished.");
    const updated = await prisma.seoReport.update({
      where: { id: report.id },
      data: { status: "unpublished", unpublishedAt: new Date(), returnReason: String(opts.reason).trim() },
    });
    const stillPublished = await prisma.seoReport.count({
      where: {
        engagementId: report.engagementId,
        month: report.month,
        status: "published",
        id: { not: report.id },
      },
    });
    if (stillPublished === 0) {
      await prisma.seoKeyword.updateMany({
        where: { engagementId: report.engagementId, month: report.month, status: "published" },
        data: { status: "draft" },
      });
    }
    await writeSeoEvent({
      engagementId: report.engagementId,
      itemType: "report",
      itemId: report.id,
      action: "unpublished",
      actorType: "admin",
      actorId: opts.actorId,
      meta: { reason: opts.reason },
    });
    return { item: updated };
  }

  if (report.status !== "submitted") return jsonError("Only a submitted report can be published.");
  if (report.engagement.retainerStatus === "paused" || report.engagement.retainerStatus === "ended") {
    return jsonError("Resume this engagement before publishing.");
  }
  const updated = await prisma.seoReport.update({
    where: { id: report.id },
    data: { status: "published", publishedAt: new Date() },
  });
  await prisma.seoReport.updateMany({
    where: {
      engagementId: report.engagementId,
      month: report.month,
      status: "published",
      id: { not: report.id },
    },
    data: { status: "unpublished", unpublishedAt: new Date() },
  });
  const draftKeywords = await prisma.seoKeyword.count({
    where: { engagementId: report.engagementId, month: report.month, status: "draft" },
  });
  if (draftKeywords > 0) {
    await prisma.seoKeyword.deleteMany({
      where: { engagementId: report.engagementId, month: report.month, status: "published" },
    });
  }
  await prisma.seoKeyword.updateMany({
    where: { engagementId: report.engagementId, month: report.month, status: "draft" },
    data: { status: "published" },
  });
  const email = await notifyCustomers(report.engagement.orgId, ["owner", "billing", "viewer"], {
    title: `SEO report published for ${report.month}`,
    detail: `${report.engagement.property.name}: the ${report.month} SEO report is now in your client portal.`,
  }, "weekly");
  await writeSeoEvent({
    engagementId: report.engagementId,
    itemType: "report",
    itemId: report.id,
    action: "published",
    actorType: "admin",
    actorId: opts.actorId,
    meta: { emailFailed: email.failed },
  });
  await writeSeoNotice({
    engagementId: report.engagementId,
    audience: "staff",
    staffUserId: report.engagement.teamLeadId,
    title: "Report published",
    body: `${report.month} report is now visible in the client portal.`,
  });
  return { item: updated, emailFailed: email.failed };
}

async function actOnProgress(opts: { actorId: string; action: string; id: string; reason?: string }) {
  const note = await prisma.seoProgressNote.findUnique({
    where: { id: opts.id },
    include: { engagement: { include: { org: true, property: true } } },
  });
  if (!note) return jsonError("Progress note not found.", 404);
  if (opts.action === "return") {
    if (note.status !== "submitted") return jsonError("Only a submitted progress note can be returned.");
    const updated = await prisma.seoProgressNote.update({
      where: { id: note.id },
      data: { status: "returned", returnReason: String(opts.reason).trim() },
    });
    await notifyLead(note.engagement, "Progress note returned", String(opts.reason).trim(), opts.actorId, "progress", note.id, "returned");
    return { item: updated };
  }
  if (opts.action === "unpublish") {
    if (note.status !== "published") return jsonError("Only a published progress note can be unpublished.");
    const updated = await prisma.seoProgressNote.update({
      where: { id: note.id },
      data: { status: "unpublished", unpublishedAt: new Date(), returnReason: String(opts.reason).trim() },
    });
    await writeSeoEvent({
      engagementId: note.engagementId,
      itemType: "progress",
      itemId: note.id,
      action: "unpublished",
      actorType: "admin",
      actorId: opts.actorId,
    });
    return { item: updated };
  }
  if (note.status !== "submitted") return jsonError("Only a submitted progress note can be published.");
  if (note.engagement.retainerStatus === "paused" || note.engagement.retainerStatus === "ended") {
    return jsonError("Resume this engagement before publishing.");
  }
  const updated = await prisma.seoProgressNote.update({
    where: { id: note.id },
    data: { status: "published", publishedAt: new Date() },
  });
  const email = await notifyCustomers(note.engagement.orgId, ["owner", "billing", "viewer"], {
    title: "SEO progress update published",
    detail: `${note.engagement.property.name}: a new SEO progress update is in your client portal.`,
  }, "weekly");
  await writeSeoEvent({
    engagementId: note.engagementId,
    itemType: "progress",
    itemId: note.id,
    action: "published",
    actorType: "admin",
    actorId: opts.actorId,
    meta: { emailFailed: email.failed },
  });
  return { item: updated, emailFailed: email.failed };
}

async function actOnReview(opts: { actorId: string; action: string; id: string; reason?: string }) {
  const review = await prisma.seoReviewRequest.findUnique({
    where: { id: opts.id },
    include: { engagement: { include: { org: true, property: true } } },
  });
  if (!review) return jsonError("Review request not found.", 404);
  if (opts.action === "return") {
    if (review.status !== "submitted") return jsonError("Only a submitted review request can be returned.");
    const updated = await prisma.seoReviewRequest.update({
      where: { id: review.id },
      data: { status: "returned", returnReason: String(opts.reason).trim() },
    });
    await notifyLead(review.engagement, "Review request returned", String(opts.reason).trim(), opts.actorId, "review", review.id, "returned");
    return { item: updated };
  }
  if (opts.action === "unpublish") {
    if (review.status !== "published") return jsonError("Only a published review request can be unpublished.");
    const updated = await prisma.seoReviewRequest.update({
      where: { id: review.id },
      data: { status: "returned", returnReason: String(opts.reason).trim() },
    });
    await writeSeoEvent({
      engagementId: review.engagementId,
      itemType: "review",
      itemId: review.id,
      action: "unpublished",
      actorType: "admin",
      actorId: opts.actorId,
    });
    return { item: updated };
  }
  if (review.status !== "submitted") return jsonError("Only a submitted review request can be published.");
  if (review.engagement.retainerStatus === "paused" || review.engagement.retainerStatus === "ended") {
    return jsonError("Resume this engagement before publishing.");
  }
  const updated = await prisma.seoReviewRequest.update({
    where: { id: review.id },
    data: { status: "published", publishedAt: new Date() },
  });
  const email = await notifyCustomers(review.engagement.orgId, ["owner", "technical"], {
    title: "SEO review requested",
    detail: `${review.engagement.property.name}: please review ${review.pageUrl} in your client portal.`,
  }, "approval");
  await writeSeoEvent({
    engagementId: review.engagementId,
    itemType: "review",
    itemId: review.id,
    action: "published",
    actorType: "admin",
    actorId: opts.actorId,
    meta: { emailFailed: email.failed },
  });
  return { item: updated, emailFailed: email.failed };
}

async function actOnDeliverable(opts: { actorId: string; action: string; id: string; reason?: string }) {
  const file = await prisma.seoDeliverable.findUnique({
    where: { id: opts.id },
    include: { engagement: { include: { org: true, property: true } } },
  });
  if (!file) return jsonError("Deliverable not found.", 404);
  if (opts.action === "return") {
    if (file.status !== "submitted") return jsonError("Only a submitted file can be returned.");
    const updated = await prisma.seoDeliverable.update({
      where: { id: file.id },
      data: { status: "returned", returnReason: String(opts.reason).trim() },
    });
    await notifyLead(file.engagement, "File returned", String(opts.reason).trim(), opts.actorId, "deliverable", file.id, "returned");
    return { item: updated };
  }
  if (opts.action === "unpublish") {
    if (file.status !== "published") return jsonError("Only a published file can be unpublished.");
    const updated = await prisma.seoDeliverable.update({
      where: { id: file.id },
      data: { status: "unpublished", unpublishedAt: new Date(), returnReason: String(opts.reason).trim() },
    });
    await writeSeoEvent({
      engagementId: file.engagementId,
      itemType: "deliverable",
      itemId: file.id,
      action: "unpublished",
      actorType: "admin",
      actorId: opts.actorId,
    });
    return { item: updated };
  }
  if (file.status !== "submitted") return jsonError("Only a submitted file can be published.");
  if (file.engagement.retainerStatus === "paused" || file.engagement.retainerStatus === "ended") {
    return jsonError("Resume this engagement before publishing.");
  }
  const updated = await prisma.seoDeliverable.update({
    where: { id: file.id },
    data: { status: "published", publishedAt: new Date() },
  });
  const email = await notifyCustomers(file.engagement.orgId, ["owner", "billing", "viewer"], {
    title: "SEO file published",
    detail: `${file.engagement.property.name}: ${file.title} is now in your client portal.`,
  }, "weekly");
  await writeSeoEvent({
    engagementId: file.engagementId,
    itemType: "deliverable",
    itemId: file.id,
    action: "published",
    actorType: "admin",
    actorId: opts.actorId,
    meta: { emailFailed: email.failed },
  });
  return { item: updated, emailFailed: email.failed };
}

async function notifyLead(
  engagement: { id: string; teamLeadId: string },
  title: string,
  reason: string,
  actorId: string,
  itemType: string,
  itemId: string,
  action: string
) {
  await writeSeoEvent({
    engagementId: engagement.id,
    itemType,
    itemId,
    action,
    actorType: "admin",
    actorId,
    meta: { reason },
  });
  await writeSeoNotice({
    engagementId: engagement.id,
    audience: "staff",
    staffUserId: engagement.teamLeadId,
    title,
    body: reason,
  });
}

async function notifyCustomers(
  orgId: string,
  roles: string[],
  mail: { title: string; detail: string },
  pref: keyof PortalEmailPrefs = "weekly"
): Promise<{ failed: boolean }> {
  const users = await prisma.customerUser.findMany({
    where: { orgId, status: "active", role: { in: roles } },
    select: { email: true, name: true, emailPrefs: true },
  });
  let failed = false;
  for (const user of users) {
    if (!parseEmailPrefs(user.emailPrefs)[pref]) continue;
    try {
      await sendSeoPublishedEmail({ to: user.email, name: user.name, orgName: "", ...mail });
    } catch {
      failed = true;
    }
  }
  if (failed) {
    await writeSeoNotice({
      audience: "admin",
      title: "SEO email failed",
      body: "The item is published in the client portal, but one or more customer emails could not be sent.",
    });
  }
  return { failed };
}

export async function loadPortalSeo(orgId: string, propertyId: string) {
  const engagement = await prisma.seoEngagement.findFirst({
    where: { orgId, propertyId },
    include: {
      property: { select: { id: true, name: true, productionUrl: true, domainName: true } },
      reports: {
        where: { status: "published" },
        orderBy: [{ month: "desc" }, { version: "desc" }],
      },
      progressNotes: {
        where: { status: "published" },
        orderBy: { publishedAt: "desc" },
      },
      keywords: {
        where: { status: "published" },
        orderBy: [{ month: "desc" }, { keyword: "asc" }],
      },
      reviews: {
        where: { status: { in: ["published", "decided"] } },
        orderBy: { publishedAt: "desc" },
      },
      deliverables: {
        where: { status: "published" },
        orderBy: { publishedAt: "desc" },
      },
    },
  });
  if (!engagement) return engagement;
  const latestByMonth = new Map<string, (typeof engagement.reports)[number]>();
  for (const report of engagement.reports) {
    const current = latestByMonth.get(report.month);
    if (!current || report.version > current.version) latestByMonth.set(report.month, report);
  }
  return {
    ...engagement,
    reports: Array.from(latestByMonth.values()).sort((a, b) => b.month.localeCompare(a.month) || b.version - a.version),
  };
}

export async function decidePortalReview(opts: {
  orgId: string;
  userId: string;
  reviewId: string;
  decision: "approved" | "changes_requested";
  comment?: string;
}) {
  const review = await prisma.seoReviewRequest.findFirst({
    where: { id: opts.reviewId, engagement: { orgId: opts.orgId }, status: "published" },
    include: { engagement: true },
  });
  if (!review) return jsonError("This review request is not available.", 404);
  if (review.engagement.retainerStatus === "paused" || review.engagement.retainerStatus === "ended") {
    return jsonError("This SEO engagement is not accepting review decisions right now.");
  }
  if (opts.decision === "changes_requested" && !String(opts.comment || "").trim()) {
    return jsonError("Tell the team what should change.");
  }
  const updated = await prisma.seoReviewRequest.update({
    where: { id: review.id },
    data: {
      status: "decided",
      decision: opts.decision,
      customerComment: String(opts.comment || "").trim() || null,
      decidedById: opts.userId,
      decidedAt: new Date(),
    },
  });
  await writeSeoEvent({
    engagementId: review.engagementId,
    itemType: "review",
    itemId: review.id,
    action: "customer_decision",
    actorType: "customer",
    actorId: opts.userId,
    meta: { decision: opts.decision },
  });
  await writeSeoNotice({
    engagementId: review.engagementId,
    audience: "staff",
    staffUserId: review.engagement.teamLeadId,
    title: "Customer review decision",
    body: opts.decision === "approved" ? "The customer approved the review request." : `The customer requested changes: ${opts.comment}`,
  });
  if (opts.decision === "changes_requested") {
    await writeSeoNotice({
      engagementId: review.engagementId,
      audience: "admin",
      title: "Customer requested SEO changes",
      body: String(opts.comment || "").trim(),
    });
  }
  return { item: updated };
}
