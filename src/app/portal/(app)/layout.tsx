import { redirect } from "next/navigation";
import { Suspense } from "react";
import PortalShell from "@/components/portal/PortalShell";
import prisma from "@/lib/prisma";
import { loadPortalChrome } from "@/lib/portal/chrome";
import { maybeSendWeeklySummary } from "@/lib/portal/notify";
import { readPortalSession } from "@/lib/portal/server-session";

export const dynamic = "force-dynamic";

export default async function PortalAppLayout({ children }: { children: React.ReactNode }) {
  const session = await readPortalSession();
  if (!session) redirect("/portal/login");
  const user = await prisma.customerUser.findUnique({ where: { id: session.sub } });
  if (!user || user.status !== "active") redirect("/portal/login?disabled=1");
  const org = await prisma.customerOrg.findUnique({ where: { id: user.orgId } });
  if (!org || org.status === "suspended" || org.status === "archived") redirect("/portal/login?closed=1");
  void maybeSendWeeklySummary(user.id, user.orgId);
  const role = user.role as "owner" | "billing" | "technical" | "viewer";
  const chrome = await loadPortalChrome(user.orgId, role, user.id);
  const setupTwoStep = org.requireTwoStep && !user.totpEnabled && !user.twoStepEmail;

  return (
    <Suspense fallback={<div className="portal-root" style={{ padding: 32 }}>Loading portal...</div>}>
      <PortalShell
        name={user.name}
        orgName={org.name}
        role={role}
        sessionExpiresAt={session.exp}
        chrome={chrome}
        setupTwoStep={setupTwoStep}
      >
        {children}
      </PortalShell>
    </Suspense>
  );
}
