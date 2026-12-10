import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { todayKey, utcDay } from "@/lib/workflow-progress";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TP_SOURCE = "team_progress";
const EXCLUDED = new Set(["completed", "on_hold"]);

/**
 * Team Progress boards only (Project.source = team_progress).
 * Project Manager projects are never returned here — keep the two modules isolated.
 */
export async function GET() {
  try {
    const todayStart = utcDay(todayKey());
    const todayEnd = new Date(todayStart.getTime() + 86400000);

    const boards = await prisma.project.findMany({
      where: { source: TP_SOURCE },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        projectName: true,
        status: true,
        source: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { workflowTasks: true } },
      },
    });

    const boardIds = boards.map((b) => b.id);
    const openToday =
      boardIds.length === 0
        ? []
        : await prisma.workflowTask.groupBy({
            by: ["projectId"],
            where: {
              projectId: { in: boardIds },
              workDate: { gte: todayStart, lt: todayEnd },
              status: { not: "done" },
            },
            _count: { _all: true },
          });

    const openByProject = new Map(
      openToday
        .filter((row) => row.projectId)
        .map((row) => [row.projectId as string, row._count._all])
    );

    const teamBoards = boards.map((p) => ({
      id: p.id,
      projectName: p.projectName,
      status: p.status,
      source: "team_progress" as const,
      isActive: !EXCLUDED.has(p.status),
      taskCount: p._count.workflowTasks,
      openToday: openByProject.get(p.id) || 0,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    }));

    const active = teamBoards.filter((p) => p.isActive);
    const running = [...active].sort((a, b) => {
      if (b.openToday !== a.openToday) return b.openToday - a.openToday;
      return a.projectName.localeCompare(b.projectName);
    });

    return NextResponse.json({
      teamBoards,
      /** Assign dropdown + side list — Team Progress boards only */
      options: [...active].sort((a, b) => a.projectName.localeCompare(b.projectName)),
      running,
    });
  } catch (error) {
    console.error("board-projects GET", error);
    return NextResponse.json({ error: "Failed to load board projects" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const projectName = String(body.projectName || body.name || "").trim();
    if (!projectName) {
      return NextResponse.json({ error: "Project name is required" }, { status: 400 });
    }
    if (projectName.length > 120) {
      return NextResponse.json({ error: "Name is too long (max 120)" }, { status: 400 });
    }

    const note = String(body.note || body.description || "").trim();

    const project = await prisma.project.create({
      data: {
        projectName,
        description: note || null,
        clientName: "Team Progress",
        clientEmail: "team-progress@internal",
        clientPhone: "—",
        companyName: "Team Progress board",
        services: ["Team Progress"],
        status: "development",
        source: TP_SOURCE,
        priority: "medium",
        progress: 0,
        budget: 0,
        spent: 0,
        teamMembers: [],
        phaseGates: [],
      },
      select: {
        id: true,
        projectName: true,
        status: true,
        source: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      project: {
        ...project,
        source: TP_SOURCE,
        isActive: true,
        taskCount: 0,
        openToday: 0,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("board-projects POST", error);
    return NextResponse.json({ error: "Failed to create project" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const existing = await prisma.project.findFirst({
      where: { id, source: TP_SOURCE },
      select: { id: true, status: true, projectName: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Team Progress project not found" }, { status: 404 });
    }

    const data: { projectName?: string; status?: string; description?: string | null } = {};

    if (typeof body.projectName === "string" || typeof body.name === "string") {
      const name = String(body.projectName || body.name || "").trim();
      if (!name) return NextResponse.json({ error: "Project name is required" }, { status: 400 });
      data.projectName = name;
    }

    if (typeof body.note === "string" || typeof body.description === "string") {
      const note = String(body.note ?? body.description ?? "").trim();
      data.description = note || null;
    }

    if (typeof body.isActive === "boolean") {
      data.status = body.isActive ? "development" : "on_hold";
    } else if (typeof body.status === "string" && body.status.trim()) {
      data.status = body.status.trim();
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const project = await prisma.project.update({
      where: { id },
      data,
      select: {
        id: true,
        projectName: true,
        status: true,
        source: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { workflowTasks: true } },
      },
    });

    return NextResponse.json({
      project: {
        id: project.id,
        projectName: project.projectName,
        status: project.status,
        source: project.source,
        isActive: !EXCLUDED.has(project.status),
        taskCount: project._count.workflowTasks,
        openToday: 0,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("board-projects PATCH", error);
    return NextResponse.json({ error: "Failed to update project" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id =
      String(request.nextUrl.searchParams.get("id") || "").trim() ||
      String((await request.json().catch(() => ({}))).id || "").trim();
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const existing = await prisma.project.findFirst({
      where: { id, source: TP_SOURCE },
      select: {
        id: true,
        projectName: true,
        _count: { select: { workflowTasks: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Team Progress project not found" }, { status: 404 });
    }

    // WorkflowTask.projectId is onDelete: SetNull — tasks stay, project link clears.
    await prisma.project.delete({ where: { id } });

    return NextResponse.json({
      ok: true,
      id: existing.id,
      projectName: existing.projectName,
      unlinkedTasks: existing._count.workflowTasks,
    });
  } catch (error) {
    console.error("board-projects DELETE", error);
    return NextResponse.json({ error: "Failed to delete project" }, { status: 500 });
  }
}
