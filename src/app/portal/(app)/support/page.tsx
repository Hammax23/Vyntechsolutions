import { SupportForm } from "@/components/portal/PortalActions";
import { PortalCard, PortalRow } from "@/components/portal/PortalCard";
import prisma from "@/lib/prisma";
import { canOpenSupport } from "@/lib/portal/acl";
import { formatPortalDate, statusLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalSupportPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, selected } = await requirePortalPage(searchParams.property);
  const requests = await prisma.customerSupportRequest.findMany({
    where: { orgId: session.orgId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Support</h1>
      <PortalCard title="Maintenance and support">
        <PortalRow label="Maintenance plan" value={selected?.managedMaintenance ? "Active" : "Optional, not subscribed"} />
        {canOpenSupport(session.role) ? <SupportForm propertyId={selected?.id || null} /> : <p>Your role can view requests. Ask the account owner to open a new request.</p>}
      </PortalCard>
      <PortalCard title="Requests">
        {requests.length === 0 ? <p>No support requests yet.</p> : null}
        {requests.map((item) => (
          <div key={item.id} className="border-b border-slate-100 py-3">
            <PortalRow label={item.subject} value={statusLabel(item.status)} />
            <p>{item.message}</p>
            <p className="text-xs text-slate-500">{formatPortalDate(item.createdAt)}</p>
          </div>
        ))}
      </PortalCard>
    </div>
  );
}
