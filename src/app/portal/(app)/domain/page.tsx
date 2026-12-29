import { PortalCard, PortalRow } from "@/components/portal/PortalCard";
import { formatPortalDate } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalDomainPage({ searchParams }: { searchParams: { property?: string } }) {
  const { selected } = await requirePortalPage(searchParams.property);
  if (!selected) return <PortalCard title="Domain"><p>No project is attached yet.</p></PortalCard>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Domain</h1>
      <PortalCard title="Domain and hosting">
        <PortalRow label="Domain" value={selected.domainName || "Not recorded"} />
        <PortalRow label="Managed by" value={selected.domainManagedBy === "customer" ? "Customer" : "VynTech Solutions"} />
        <PortalRow label="Registrar" value={selected.registrar || "Not recorded"} />
        <PortalRow label="Registrant" value={selected.registrant || "Not recorded"} />
        <PortalRow label="Expiry" value={formatPortalDate(selected.domainExpiry)} />
        <PortalRow label="Transfer lock" value={formatPortalDate(selected.domainLockUntil)} />
        <PortalRow label="Nameservers" value={selected.nameservers || "Not recorded"} />
        <PortalRow label="DNS host" value={selected.dnsHost || "Not recorded"} />
      </PortalCard>
      <PortalCard title="Hosting">
        <PortalRow label="Provider" value={selected.hostingProvider || "Not recorded"} />
        <PortalRow label="Plan" value={selected.hostingPlan || "Not recorded"} />
        <PortalRow label="Renewal" value={formatPortalDate(selected.hostingRenewalAt)} />
        <PortalRow label="SSL" value={selected.sslStatus || "Not recorded"} />
        <PortalRow label="SSL expiry" value={formatPortalDate(selected.sslExpiry)} />
        <PortalRow label="Managed hosting" value={selected.managedHosting ? "Yes" : "No"} />
        <PortalRow label="Service status" value={selected.serviceSuspended ? "Suspended" : "Active"} />
      </PortalCard>
    </div>
  );
}
