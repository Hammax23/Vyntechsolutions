import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { notSystemStaffWhere, requireStaff } from "@/lib/workflow-auth";
import { publicStaff } from "@/lib/workflow-progress";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await requireStaff();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const projectId = String(url.searchParams.get("projectId") || "").trim();
  let rosterIds: string[] | null = null;
  if (projectId) {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { source: true },
    });
    if (project?.source === "seo") {
      const engagement = await prisma.seoEngagement.findUnique({
        where: { workflowProjectId: projectId },
        select: { teamLeadId: true, members: { select: { staffUserId: true } } },
      });
      rosterIds = engagement
        ? Array.from(new Set([engagement.teamLeadId, ...engagement.members.map((item) => item.staffUserId)]))
        : [];
    }
  }

  const staff = await prisma.staffUser.findMany({
    where: {
      isActive: true,
      ...notSystemStaffWhere(),
      ...(rosterIds ? { id: { in: rosterIds } } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, role: true, isActive: true, color: true },
  });

  return NextResponse.json({ staff: staff.map(publicStaff) });
}
