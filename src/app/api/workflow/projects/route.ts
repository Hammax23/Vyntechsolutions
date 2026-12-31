import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireStaff } from "@/lib/workflow-auth";
import { seoBoardIdsForStaff } from "@/lib/seo/access";
import { SEO_BOARD_SOURCE } from "@/lib/seo/constants";

export const dynamic = "force-dynamic";

const EXCLUDED_STATUSES = ["completed", "on_hold"];

/**
 * Daily Progress boards: Team Progress for everyone, plus roster-scoped SEO boards.
 * Project Manager projects stay excluded.
 */
export async function GET() {
  const me = await requireStaff();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const seoIds = await seoBoardIdsForStaff(me.id);
    const boards = await prisma.project.findMany({
      where: {
        status: { notIn: EXCLUDED_STATUSES },
        OR: [
          { source: "team_progress" },
          ...(seoIds.length ? [{ source: SEO_BOARD_SOURCE, id: { in: seoIds } }] : []),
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
      phaseLabel: p.source === SEO_BOARD_SOURCE ? "SEO" : "Team Progress",
      source: p.source,
    }));

    return NextResponse.json({ projects });
  } catch (error) {
    console.error("workflow projects GET", error);
    return NextResponse.json({ error: "Failed to load projects" }, { status: 500 });
  }
}
