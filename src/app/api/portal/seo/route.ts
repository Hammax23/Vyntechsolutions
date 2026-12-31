import { NextRequest, NextResponse } from "next/server";
import { canDecideSeoReview, canViewSeo } from "@/lib/portal/acl";
import { requirePortalApi } from "@/lib/portal/require";
import { decidePortalReview, loadPortalSeo } from "@/lib/seo/items";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canViewSeo(auth.session.role)) {
    return NextResponse.json({ error: "You cannot view SEO records." }, { status: 403 });
  }
  const propertyId = String(request.nextUrl.searchParams.get("property") || "");
  if (!propertyId) return NextResponse.json({ error: "property required" }, { status: 400 });
  const seo = await loadPortalSeo(auth.session.orgId, propertyId);
  return NextResponse.json({ seo });
}

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canDecideSeoReview(auth.session.role)) {
    return NextResponse.json({ error: "Only the owner or a technical user can decide a review request." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const decision = String(body.decision || "");
  if (decision !== "approved" && decision !== "changes_requested") {
    return NextResponse.json({ error: "Choose Approve or Request changes." }, { status: 400 });
  }
  const result = await decidePortalReview({
    orgId: auth.session.orgId,
    userId: auth.session.sub,
    reviewId: String(body.reviewId || ""),
    decision,
    comment: String(body.comment || ""),
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
