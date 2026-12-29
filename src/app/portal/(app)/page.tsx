import Link from "next/link";
import { LockedNote, PortalCard, PortalRow } from "@/components/portal/PortalCard";
import { formatPortalDate, ownershipLabel, platformLabel, projectNoun, serviceLabel, statusLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalHomePage({
  searchParams,
}: {
  searchParams: { property?: string };
}) {
  const { org, properties, selected, payment, openSupport, openTransfer } = await requirePortalPage(searchParams.property);
  if (!selected) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-slate-900">Home</h1>
        <PortalCard title="Welcome">
          <p>Your account is active. VynTech Solutions will attach your project record here.</p>
        </PortalCard>
      </div>
    );
  }

  const owned = selected.ownershipStatus === "owned";
  const nextRenewal = selected.hostingRenewalAt || selected.domainExpiry;
  const noun = projectNoun(selected.serviceType);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Home</h1>
      {properties.length > 1 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {properties.map((property) => (
            <PortalCard key={property.id} title={property.name}>
              <PortalRow label="Service" value={serviceLabel(property.serviceType)} />
              <PortalRow label="Ownership" value={ownershipLabel(property.ownershipStatus, property.status)} />
              <PortalRow label="Live project" value={property.productionUrl || "Not recorded"} />
              <PortalRow label="Next renewal" value={formatPortalDate(property.hostingRenewalAt || property.domainExpiry)} />
              <Link
                className="inline-flex rounded-md bg-[#0055FF] px-4 py-2 text-sm font-medium text-white"
                href={`/portal?property=${property.id}`}
              >
                Open {projectNoun(property.serviceType).toLowerCase()}
              </Link>
            </PortalCard>
          ))}
        </div>
      ) : null}
      <PortalCard title={selected.name}>
        <PortalRow label="Account" value={org?.name || ""} />
        <PortalRow label="Service" value={serviceLabel(selected.serviceType)} />
        <PortalRow label="Ownership" value={ownershipLabel(selected.ownershipStatus, selected.status)} />
        <PortalRow label="Platform" value={platformLabel(selected.platformType)} />
        <PortalRow label={`Live ${noun.toLowerCase()}`} value={selected.productionUrl || "Not recorded"} />
        <PortalRow label="Next renewal" value={formatPortalDate(nextRenewal)} />
        <PortalRow label="Payment" value={payment?.detail || "Not recorded"} />
        {!owned ? (
          <LockedNote>Source files, database exports, and transfer stay closed until full payment and handover are complete.</LockedNote>
        ) : (
          <p>You own this {noun.toLowerCase()}. VynTech Solutions manages services only while you choose to stay.</p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <Link className="rounded-md bg-[#0055FF] px-4 py-2 text-sm font-medium text-white" href={`/portal/billing?property=${selected.id}`}>
            View billing
          </Link>
          <Link className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium" href={`/portal/files?property=${selected.id}`}>
            Open files
          </Link>
        </div>
      </PortalCard>
      <PortalCard title="What needs attention">
        <PortalRow label="Open support requests" value={String(openSupport)} />
        <PortalRow label="Transfer" value={openTransfer ? statusLabel(openTransfer.status) : "None"} />
        <PortalRow label="Last backup" value={selected.lastBackupStatus || "Not recorded"} />
        <PortalRow
          label="Next step"
          value={owned ? "Review files or renewals" : "Complete payment and wait for handover"}
        />
      </PortalCard>
    </div>
  );
}
