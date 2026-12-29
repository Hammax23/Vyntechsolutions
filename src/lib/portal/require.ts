import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { portalCookieName, verifyPortalSession, type PortalSessionPayload } from "@/lib/portal/session";

export async function requirePortalApi(
  request: NextRequest
): Promise<{ session: PortalSessionPayload } | { response: NextResponse }> {
  const token = request.cookies.get(portalCookieName())?.value;
  const session = await verifyPortalSession(token);
  if (!session) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const user = await prisma.customerUser.findUnique({
    where: { id: session.sub },
    select: { status: true, orgId: true, role: true, org: { select: { status: true } } },
  });
  if (!user || user.status !== "active" || user.orgId !== session.orgId) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (user.org.status === "suspended" || user.org.status === "archived") {
    return { response: NextResponse.json({ error: "This client account is closed." }, { status: 403 }) };
  }
  return { session: { ...session, role: user.role as PortalSessionPayload["role"] } };
}
