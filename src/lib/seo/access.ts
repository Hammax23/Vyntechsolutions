import prisma from "@/lib/prisma";
import { SEO_BOARD_SOURCE } from "@/lib/seo/constants";

export async function seoBoardIdsForStaff(staffId: string): Promise<string[]> {
  const [lead, member] = await Promise.all([
    prisma.seoEngagement.findMany({
      where: { teamLeadId: staffId },
      select: { workflowProjectId: true },
    }),
    prisma.seoTeamMember.findMany({
      where: { staffUserId: staffId },
      select: { engagement: { select: { workflowProjectId: true } } },
    }),
  ]);
  return Array.from(
    new Set([
      ...lead.map((item) => item.workflowProjectId),
      ...member.map((item) => item.engagement.workflowProjectId),
    ])
  );
}

export async function leadEngagementIds(staffId: string): Promise<string[]> {
  const rows = await prisma.seoEngagement.findMany({
    where: { teamLeadId: staffId },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

export async function staffCanUseSeoBoard(staffId: string, projectId: string): Promise<boolean> {
  const ids = await seoBoardIdsForStaff(staffId);
  return ids.includes(projectId);
}

export async function loadLeadEngagement(staffId: string, engagementId: string) {
  return prisma.seoEngagement.findFirst({
    where: { id: engagementId, teamLeadId: staffId },
    include: {
      property: { select: { id: true, name: true, orgId: true, serviceType: true, productionUrl: true } },
      org: { select: { id: true, name: true, status: true } },
      members: { include: { staffUser: { select: { id: true, name: true, email: true, role: true, isActive: true } } } },
      teamLead: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function rosterStaffIds(engagementId: string): Promise<string[]> {
  const engagement = await prisma.seoEngagement.findUnique({
    where: { id: engagementId },
    select: {
      teamLeadId: true,
      members: { select: { staffUserId: true } },
    },
  });
  if (!engagement) return [];
  return Array.from(new Set([engagement.teamLeadId, ...engagement.members.map((item) => item.staffUserId)]));
}

export async function engagementForBoard(projectId: string) {
  return prisma.seoEngagement.findUnique({
    where: { workflowProjectId: projectId },
    select: { id: true, teamLeadId: true, retainerStatus: true, orgId: true },
  });
}

export function isSeoBoardSource(source: string | null | undefined): boolean {
  return source === SEO_BOARD_SOURCE;
}
