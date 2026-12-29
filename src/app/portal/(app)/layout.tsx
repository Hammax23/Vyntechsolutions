import { redirect } from "next/navigation";
import { Suspense } from "react";
import PortalShell from "@/components/portal/PortalShell";
import prisma from "@/lib/prisma";
import { loadOrgProperties } from "@/lib/portal/data";
import { readPortalSession } from "@/lib/portal/server-session";

export const dynamic = "force-dynamic";

export default async function PortalAppLayout({ children }: { children: React.ReactNode }) {
  const session = await readPortalSession();
  if (!session) redirect("/portal/login");
  const user = await prisma.customerUser.findUnique({ where: { id: session.sub } });
  if (!user || user.status !== "active") redirect("/portal/login?expired=1");
  const org = await prisma.customerOrg.findUnique({ where: { id: user.orgId } });
  if (!org || org.status === "suspended" || org.status === "archived") redirect("/portal/login?expired=1");
  const properties = await loadOrgProperties(user.orgId);

  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-600">Loading portal...</div>}>
      <PortalShell
        name={user.name}
        orgName={org.name}
        sessionExpiresAt={session.exp}
        properties={properties.map((item) => ({
          id: item.id,
          name: item.name,
          serviceType: item.serviceType,
          emailIncluded: item.emailIncluded,
          domainName: item.domainName,
        }))}
      >
        {children}
      </PortalShell>
    </Suspense>
  );
}
