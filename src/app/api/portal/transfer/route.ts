import { NextRequest, NextResponse } from "next/server";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ error: "Transfer is not available in the Client Portal." }, { status: 404 });
}
