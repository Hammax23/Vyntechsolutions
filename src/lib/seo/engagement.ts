import prisma from "@/lib/prisma";
import { writePortalAudit } from "@/lib/portal/audit";
import { SEO_BOARD_SOURCE, currentTorontoMonth, isMonthKey, isRetainerStatus } from "@/lib/seo/constants";
import { writeSeoEvent, writeSeoNotice } from "@/lib/seo/events";

export async function syncSeoRoster(engagementId: string, teamLeadId: string, memberIds: string[]) {
  const uniqueMembers = Array.from(new Set(memberIds.filter((id) => id && id !== teamLeadId)));
  const engagement = await prisma.seoEngagement.findUnique({
    where: { id: engagementId },
    select: { workflowProjectId: true },
  });
  if (!engagement) throw new Error("SEO engagement not found.");

  const rosterIds = [teamLeadId, ...uniqueMembers];
  await prisma.$transaction(async (tx) => {
    await tx.seoTeamMember.deleteMany({
      where: { engagementId, staffUserId: { notIn: uniqueMembers.length ? uniqueMembers : ["__none__"] } },
    });
    for (const staffUserId of uniqueMembers) {
      await tx.seoTeamMember.upsert({
        where: { engagementId_staffUserId: { engagementId, staffUserId } },
        update: {},
        create: { engagementId, staffUserId },
      });
    }
    await tx.projectTeamMember.deleteMany({
      where: { projectId: engagement.workflowProjectId, staffUserId: { notIn: rosterIds } },
    });
    for (const staffUserId of rosterIds) {
      await tx.projectTeamMember.upsert({
        where: { projectId_staffUserId: { projectId: engagement.workflowProjectId, staffUserId } },
        update: {},
        create: { projectId: engagement.workflowProjectId, staffUserId },
      });
    }
  });
}

export async function ensureSeoEngagementForProperty(propertyId: string, actorId: string) {
  const property = await prisma.customerProperty.findUnique({
    where: { id: propertyId },
    include: { seoEngagement: { select: { id: true } } },
  });
  if (!property || property.serviceType !== "seo-digital-marketing" || property.seoEngagement) {
    return property?.seoEngagement || null;
  }
  const leads = await prisma.staffUser.findMany({
    where: { isActive: true, role: "team_lead" },
    select: { id: true },
  });
  if (leads.length !== 1) return null;
  return createSeoEngagement({
    propertyId: property.id,
    teamLeadId: leads[0].id,
    memberIds: [],
    startMonth: currentTorontoMonth(),
    targetSiteUrl: property.productionUrl || "",
    actorId,
  });
}

export async function createSeoEngagement(opts: {
  propertyId: string;
  teamLeadId: string;
  memberIds: string[];
  packageName?: string;
  startMonth: string;
  targetSiteUrl?: string;
  targetMarket?: string;
  actorId: string;
}) {
  if (!isMonthKey(opts.startMonth)) {
    throw new Error("Start month must use YYYY-MM.");
  }
  const property = await prisma.customerProperty.findUnique({
    where: { id: opts.propertyId },
    include: { org: true, seoEngagement: true },
  });
  if (!property) throw new Error("Project record not found.");
  if (property.serviceType !== "seo-digital-marketing") {
    throw new Error("Attach an SEO/Digital Marketing service before creating an SEO engagement.");
  }
  if (property.seoEngagement) throw new Error("This SEO service already has an engagement.");
  if (property.org.status === "suspended" || property.org.status === "archived") {
    throw new Error("Restore this customer account before starting SEO delivery.");
  }

  const lead = await prisma.staffUser.findFirst({
    where: { id: opts.teamLeadId, isActive: true, role: "team_lead" },
  });
  if (!lead) throw new Error("Select an active Team Lead.");

  const memberIds = Array.from(new Set(opts.memberIds.filter(Boolean)));
  if (memberIds.length) {
    const members = await prisma.staffUser.findMany({
      where: { id: { in: memberIds }, isActive: true, role: { in: ["employee", "team_lead"] } },
      select: { id: true },
    });
    if (members.length !== memberIds.length) {
      throw new Error("Every team member must be an active staff account.");
    }
  }

  const board = await prisma.project.create({
    data: {
      projectName: /\bseo\b/i.test(property.name) ? property.name : `${property.name} SEO`,
      description: `SEO delivery board for ${property.org.name}`,
      clientName: property.org.name,
      clientEmail: property.org.billingEmail,
      clientPhone: property.org.billingPhone || "Not recorded",
      companyName: property.org.name,
      services: ["seo-digital-marketing"],
      status: "seo",
      source: SEO_BOARD_SOURCE,
      teamMembers: [],
      phaseGates: [],
    },
  });

  const engagement = await prisma.seoEngagement.create({
    data: {
      propertyId: property.id,
      orgId: property.orgId,
      teamLeadId: lead.id,
      workflowProjectId: board.id,
      retainerStatus: "onboarding",
      packageName: opts.packageName?.trim() || null,
      startMonth: opts.startMonth,
      targetSiteUrl: opts.targetSiteUrl?.trim() || property.productionUrl || null,
      targetMarket: opts.targetMarket?.trim() || null,
    },
  });

  await syncSeoRoster(engagement.id, lead.id, memberIds);
  await writeSeoEvent({
    engagementId: engagement.id,
    itemType: "engagement",
    itemId: engagement.id,
    action: "created",
    actorType: "admin",
    actorId: opts.actorId,
  });
  await writePortalAudit({
    orgId: property.orgId,
    propertyId: property.id,
    actorType: "staff",
    actorId: opts.actorId,
    action: "seo_engagement_created",
  });
  await writeSeoNotice({
    engagementId: engagement.id,
    audience: "staff",
    staffUserId: lead.id,
    title: "SEO engagement assigned",
    body: `${property.org.name} · ${property.name} is ready on Workflow.`,
  });
  return engagement;
}

export async function updateSeoEngagement(opts: {
  engagementId: string;
  teamLeadId?: string;
  memberIds?: string[];
  retainerStatus?: string;
  packageName?: string | null;
  targetSiteUrl?: string | null;
  targetMarket?: string | null;
  actorId: string;
}) {
  const engagement = await prisma.seoEngagement.findUnique({
    where: { id: opts.engagementId },
    include: { property: { select: { id: true, name: true, orgId: true } }, org: { select: { name: true } } },
  });
  if (!engagement) throw new Error("SEO engagement not found.");

  let nextLeadId = engagement.teamLeadId;
  if (opts.teamLeadId && opts.teamLeadId !== engagement.teamLeadId) {
    const lead = await prisma.staffUser.findFirst({
      where: { id: opts.teamLeadId, isActive: true, role: "team_lead" },
    });
    if (!lead) throw new Error("Select an active Team Lead.");
    nextLeadId = lead.id;
  }

  if (opts.retainerStatus && !isRetainerStatus(opts.retainerStatus)) {
    throw new Error("Select a valid retainer status.");
  }

  const updated = await prisma.seoEngagement.update({
    where: { id: engagement.id },
    data: {
      teamLeadId: nextLeadId,
      retainerStatus: opts.retainerStatus || engagement.retainerStatus,
      packageName: opts.packageName === undefined ? engagement.packageName : opts.packageName,
      targetSiteUrl: opts.targetSiteUrl === undefined ? engagement.targetSiteUrl : opts.targetSiteUrl,
      targetMarket: opts.targetMarket === undefined ? engagement.targetMarket : opts.targetMarket,
    },
  });

  const members =
    opts.memberIds ||
    (
      await prisma.seoTeamMember.findMany({
        where: { engagementId: engagement.id },
        select: { staffUserId: true },
      })
    ).map((item) => item.staffUserId);
  await syncSeoRoster(engagement.id, nextLeadId, members);

  if (nextLeadId !== engagement.teamLeadId) {
    await writeSeoEvent({
      engagementId: engagement.id,
      itemType: "engagement",
      itemId: engagement.id,
      action: "lead_reassigned",
      actorType: "admin",
      actorId: opts.actorId,
      meta: { from: engagement.teamLeadId, to: nextLeadId },
    });
    await writeSeoNotice({
      engagementId: engagement.id,
      audience: "staff",
      staffUserId: nextLeadId,
      title: "SEO engagement reassigned",
      body: `${engagement.org.name} · ${engagement.property.name} is now assigned to you. Drafts stay on this engagement.`,
    });
  }

  return updated;
}
