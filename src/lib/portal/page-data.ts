import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { loadPortalHome } from "@/lib/portal/data";
import { readPortalSession } from "@/lib/portal/server-session";

export async function requirePortalPage(propertyId?: string) {
  const session = await readPortalSession();
  if (!session) redirect("/portal/login");
  const user = await prisma.customerUser.findUnique({
    where: { id: session.sub },
    select: { status: true, orgId: true, role: true, org: { select: { status: true } } },
  });
  if (!user || user.status !== "active" || user.orgId !== session.orgId) {
    redirect("/portal/login?expired=1");
  }
  if (user.org.status === "suspended" || user.org.status === "archived") {
    redirect("/portal/login?expired=1");
  }
  const home = await loadPortalHome({ ...session, role: user.role as typeof session.role }, propertyId);
  if (!home.org) redirect("/portal/login?expired=1");
  return { session: { ...session, role: user.role as typeof session.role }, ...home };
}
