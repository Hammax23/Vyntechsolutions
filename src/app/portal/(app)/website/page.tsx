import { LockedNote, PortalCard, PortalRow } from "@/components/portal/PortalCard";
import { formatPortalDate, isHostedStorePlatform, ownershipLabel, platformLabel, projectNoun, serviceLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalWebsitePage({ searchParams }: { searchParams: { property?: string } }) {
  const { selected } = await requirePortalPage(searchParams.property);
  if (!selected) return <PortalCard title="Project"><p>No project is attached yet.</p></PortalCard>;
  const owned = selected.ownershipStatus === "owned";
  const noun = projectNoun(selected.serviceType);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">{noun}</h1>
    <PortalCard title={`${noun} and source files`}>
      <PortalRow label="Service" value={serviceLabel(selected.serviceType)} />
      <PortalRow label="Ownership" value={ownershipLabel(selected.ownershipStatus, selected.status)} />
      <PortalRow label="Platform" value={platformLabel(selected.platformType)} />
      <PortalRow label="Production" value={selected.productionUrl || "Not recorded"} />
      <PortalRow label="Staging" value={selected.stagingUrl || "Not recorded"} />
      <PortalRow label="Source export" value={!selected.capSourceExport ? "Not provided by this platform" : owned ? "Available in Files" : "Available after ownership"} />
      <PortalRow label="Platform owner transfer" value={!selected.capPlatformOwnerTransfer ? "Not required" : owned ? "Ready to complete with the platform owner" : "Available after ownership"} />
      <PortalRow label="Unlocked" value={formatPortalDate(selected.ownershipUnlockedAt)} />
      {!owned ? <LockedNote>Available after full payment and handover.</LockedNote> : <p>Open Files to download the package prepared for this project.</p>}
      {isHostedStorePlatform(selected.platformType) ? (
        <p>{platformLabel(selected.platformType)} does not provide platform source code. Ownership is completed by store owner transfer and the exports listed for this project.</p>
      ) : null}
      {selected.serviceType === "mobile-app-development" ? (
        <p>Mobile app ownership includes the source package and transfer of the App Store or Play Store listing to the customer account.</p>
      ) : null}
    </PortalCard>
    </div>
  );
}
