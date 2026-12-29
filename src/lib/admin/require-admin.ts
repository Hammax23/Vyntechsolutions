import { NextRequest, NextResponse } from "next/server";
import { adminCookieName, verifyAdminSession, type AdminSessionPayload } from "@/lib/admin-session";

export async function requireAdminApi(
  request: NextRequest
): Promise<{ session: AdminSessionPayload } | { response: NextResponse }> {
  const token = request.cookies.get(adminCookieName())?.value;
  const session = await verifyAdminSession(token);
  if (!session) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { session };
}
