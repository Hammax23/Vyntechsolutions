import { DownloadButton, FileUploadForm } from "@/components/portal/PortalActions";
import { LockedNote, PortalCard, PortalRow } from "@/components/portal/PortalCard";
import prisma from "@/lib/prisma";
import { canDownloadOwnedPackage, canUploadClientFiles } from "@/lib/portal/acl";
import { assetAllowedByCapability } from "@/lib/portal/ownership";
import { formatPortalDate } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalFilesPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, selected } = await requirePortalPage(searchParams.property);
  if (!selected) return <PortalCard title="Files"><p>No project is attached yet.</p></PortalCard>;
  const assets = await prisma.customerHandoverAsset.findMany({
    where: { propertyId: selected.id },
    orderBy: { createdAt: "desc" },
  });
  const owned = selected.ownershipStatus === "owned";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Files</h1>
      <PortalCard title="Files and backups">
        <p>Your uploaded files stay yours before and after payment. Source, database, and backup packages open after ownership unlock.</p>
        <p className="text-sm text-slate-600">A package download can include project data. Keep the file private, and use the checksum to confirm the copy is complete.</p>
        {!owned ? <LockedNote>Available after full payment and handover.</LockedNote> : null}
        {canUploadClientFiles(session.role) ? <FileUploadForm propertyId={selected.id} /> : null}
      </PortalCard>
      <PortalCard title="Available files">
        {assets.length === 0 ? <p>No files have been added yet. A backup will appear after the first successful backup.</p> : null}
        {assets.map((asset) => {
          const locked = !asset.availableBeforeOwnership && asset.kind !== "client_upload" && !owned;
          const unavailable = !assetAllowedByCapability(asset.kind, selected);
          const ownerOnly = !asset.availableBeforeOwnership && asset.kind !== "client_upload" && !canDownloadOwnedPackage(session.role);
          return (
            <div key={asset.id} className="border-b border-slate-100 py-3">
              <PortalRow label={asset.fileName} value={`${asset.kind} · ${Math.ceil(asset.byteSize / 1024)} KB`} />
              <PortalRow label="Added" value={formatPortalDate(asset.createdAt)} />
              {asset.checksum ? <PortalRow label="Checksum" value={asset.checksum.slice(0, 16)} /> : null}
              {locked ? <LockedNote>Available after full payment and handover.</LockedNote> : null}
              {!locked && unavailable ? <LockedNote>This platform does not provide that export.</LockedNote> : null}
              {!locked && !unavailable && ownerOnly ? <LockedNote>Only the account owner can download this package.</LockedNote> : null}
              {!locked && !unavailable && !ownerOnly ? (
                <DownloadButton assetId={asset.id} needsCode={asset.kind !== "client_upload"} />
              ) : null}
            </div>
          );
        })}
      </PortalCard>
    </div>
  );
}
