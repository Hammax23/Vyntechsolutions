import { TransferForm } from "@/components/portal/PortalActions";
import { LockedNote, PortalCard, PortalRow } from "@/components/portal/PortalCard";
import { canStartTransfer } from "@/lib/portal/acl";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalTransferPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, selected, openTransfer } = await requirePortalPage(searchParams.property);
  if (!selected) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-slate-900">Transfer</h1>
        <PortalCard title="Migration and transfer"><p>No project is attached yet.</p></PortalCard>
      </div>
    );
  }
  const owned = selected.ownershipStatus === "owned";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Transfer</h1>
    <PortalCard title="Migration and transfer">
      <p>You can move hosting, domain, email, store accounts, or maintenance separately. The live project stays up unless you ask to pause it. A standard export has no exit fee.</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>Choose what to move.</li>
        <li>Confirm your identity with the emailed security code.</li>
        <li>Download the handover package from Files.</li>
        <li>Complete the DNS, domain, email, or store-account steps with the new provider.</li>
        <li>Confirm the new provider is live.</li>
      </ol>
      <PortalRow label="Ownership" value={owned ? "Owned" : "Locked"} />
      <PortalRow label="Current request" value={openTransfer ? openTransfer.status.replace(/_/g, " ") : "None"} />
      {!owned ? <LockedNote>Available after full payment and handover.</LockedNote> : null}
      {owned && selected.transferFrozen ? <LockedNote>Transfer is paused while a payment review is open.</LockedNote> : null}
      {owned && !selected.transferFrozen && canStartTransfer(session.role) ? (
        <TransferForm
          propertyId={selected.id}
          canDomain={selected.capDomainTransfer}
          transferId={openTransfer?.id || null}
          transferStatus={openTransfer?.status || null}
          domainReleased={Boolean(openTransfer?.domainAuthReleasedAt)}
        />
      ) : null}
      {owned && !canStartTransfer(session.role) ? <p>Only the account owner can start a transfer.</p> : null}
    </PortalCard>
    </div>
  );
}
