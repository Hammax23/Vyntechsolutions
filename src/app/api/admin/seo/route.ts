import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { createSeoEngagement, updateSeoEngagement } from "@/lib/seo/engagement";
import { adminSeoAction, loadAdminSeoQueue } from "@/lib/seo/items";
import { isSeoItemType } from "@/lib/seo/constants";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  try {
    const [queue, staff, seoProperties] = await Promise.all([
      loadAdminSeoQueue(),
      prisma.staffUser.findMany({
        where: { isActive: true, role: { in: ["employee", "team_lead"] } },
        orderBy: { name: "asc" },
        select: { id: true, name: true, email: true, role: true },
      }),
      prisma.customerProperty.findMany({
        where: { serviceType: "seo-digital-marketing" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          orgId: true,
          productionUrl: true,
          org: { select: { name: true, status: true } },
          seoEngagement: { select: { id: true } },
        },
      }),
    ]);
    return NextResponse.json({
      ...queue,
      staff,
      seoProperties,
      role: auth.session.role,
      isOwner: auth.session.role === "owner",
    });
  } catch (error) {
    console.error("admin seo GET", error);
    return NextResponse.json({ error: "SEO approvals could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const isOwner = auth.session.role === "owner";
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");

  try {
    if (action === "create_engagement" || action === "update_engagement") {
      if (!isOwner) {
        return NextResponse.json({ error: "Only the owner can set up or change an SEO engagement." }, { status: 403 });
      }
      if (action === "create_engagement") {
        const engagement = await createSeoEngagement({
          propertyId: String(body.propertyId || ""),
          teamLeadId: String(body.teamLeadId || ""),
          memberIds: Array.isArray(body.memberIds) ? body.memberIds.map(String) : [],
          packageName: String(body.packageName || ""),
          startMonth: String(body.startMonth || ""),
          targetSiteUrl: String(body.targetSiteUrl || ""),
          targetMarket: String(body.targetMarket || ""),
          actorId: auth.session.sub,
        });
        return NextResponse.json({ engagement });
      }
      const engagement = await updateSeoEngagement({
        engagementId: String(body.engagementId || ""),
        teamLeadId: body.teamLeadId ? String(body.teamLeadId) : undefined,
        memberIds: Array.isArray(body.memberIds) ? body.memberIds.map(String) : undefined,
        retainerStatus: body.retainerStatus ? String(body.retainerStatus) : undefined,
        packageName: body.packageName === undefined ? undefined : String(body.packageName || "") || null,
        targetSiteUrl: body.targetSiteUrl === undefined ? undefined : String(body.targetSiteUrl || "") || null,
        targetMarket: body.targetMarket === undefined ? undefined : String(body.targetMarket || "") || null,
        actorId: auth.session.sub,
      });
      return NextResponse.json({ engagement });
    }

    if (action === "publish" || action === "return" || action === "unpublish") {
      const type = String(body.type || "");
      if (!isSeoItemType(type)) {
        return NextResponse.json({ error: "Unknown SEO item." }, { status: 400 });
      }
      const result = await adminSeoAction({
        actorId: auth.session.sub,
        isOwner,
        action,
        type,
        id: String(body.id || ""),
        reason: String(body.reason || ""),
      });
      if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("admin seo POST", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "SEO action could not be completed." },
      { status: 400 }
    );
  }
}
