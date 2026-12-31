import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

const EXCLUDED_STATUSES = ["completed", "on_hold"];

/**
 * Admin preview of employee Daily Progress — Team Progress boards only.
 * Project Manager projects stay out of this picker.
 */
export async function GET(request: NextRequest) {
  try {
    const staffId = String(request.nextUrl.searchParams.get("staffId") || "").trim();
    if (!staffId) {
      return NextResponse.json({ error: "staffId required" }, { status: 400 });
    }

    const staff = await prisma.staffUser.findUnique({
      where: { id: staffId },
      select: { id: true },
    });
    if (!staff) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    const seoIds = (
      await prisma.seoEngagement.findMany({
        where: {
          OR: [{ teamLeadId: staffId }, { members: { some: { staffUserId: staffId } } }],
        },
        select: { workflowProjectId: true },
      })
    ).map((item) => item.workflowProjectId);

    const boards = await prisma.project.findMany({
      where: {
        status: { notIn: EXCLUDED_STATUSES },
        OR: [
          { source: "team_progress" },
          ...(seoIds.length ? [{ source: "seo", id: { in: seoIds } }] : []),
        ],
      },
      orderBy: { projectName: "asc" },
      select: {
        id: true,
        projectName: true,
        companyName: true,
        status: true,
        progress: true,
        source: true,
      },
    });

    const projects = boards.map((p) => ({
      id: p.id,
      projectName: p.projectName,
      companyName: p.companyName || "",
      status: p.status,
      progress: typeof p.progress === "number" ? p.progress : 0,
      phaseLabel: p.source === "seo" ? "SEO" : "Team Progress",
      source: p.source,
    }));

    return NextResponse.json({ projects });
  } catch (error) {
    console.error("admin employee projects GET", error);
    return NextResponse.json({ error: "Failed to load projects" }, { status: 500 });
  }
}
