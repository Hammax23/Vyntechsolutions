import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin/require-admin";
import prisma from "@/lib/prisma";
import { loadPortalSeo } from "@/lib/seo/items";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const engagementId = String(request.nextUrl.searchParams.get("engagementId") || "");
  if (!engagementId) return NextResponse.json({ error: "engagementId required" }, { status: 400 });
  const engagement = await prisma.seoEngagement.findUnique({
    where: { id: engagementId },
    select: { orgId: true, propertyId: true },
  });
  if (!engagement) return NextResponse.json({ error: "SEO engagement not found." }, { status: 404 });
  const preview = await loadPortalSeo(engagement.orgId, engagement.propertyId);
  return NextResponse.json({ preview, role: auth.session.role });
}
