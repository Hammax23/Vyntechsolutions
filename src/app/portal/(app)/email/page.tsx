import { PortalCard, PortalRow } from "@/components/portal/PortalCard";
import { formatPortalDate } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalEmailPage({ searchParams }: { searchParams: { property?: string } }) {
  const { selected } = await requirePortalPage(searchParams.property);
  if (!selected) return <PortalCard title="Email"><p>No project is attached yet.</p></PortalCard>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Email</h1>
    <PortalCard title="Business email">
      <PortalRow label="Included" value={selected.emailIncluded ? "Yes" : "No"} />
      <PortalRow label="Provider" value={selected.emailProvider || "Not recorded"} />
      <PortalRow label="Mailboxes" value={selected.mailboxes || "Not recorded"} />
      <PortalRow label="DNS authentication" value={selected.emailDnsStatus || "Not recorded"} />
      <PortalRow label="Renewal" value={formatPortalDate(selected.emailRenewalAt)} />
      <PortalRow label="Mailbox export" value={selected.capMailboxExport ? "Available where the provider allows it" : "Not available"} />
      <PortalRow label="Managed email" value={selected.managedEmail ? "Yes" : "No"} />
    </PortalCard>
    </div>
  );
}
