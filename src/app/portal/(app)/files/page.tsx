import { Plus } from "lucide-react";
import { DownloadButton, FileUploadForm } from "@/components/portal/PortalActions";
import SeoReviewActions from "@/components/portal/SeoReviewActions";
import { PortalButton, PortalCard, PortalHeadline } from "@/components/portal/portal-ui";
import prisma from "@/lib/prisma";
import { canDecideSeoReview, canUploadClientFiles } from "@/lib/portal/acl";
import { formatBytes, formatPortalDate, hostingAccessNote, isSeoService } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import { loadPortalSeo } from "@/lib/seo/items";

export const dynamic = "force-dynamic";

export default async function PortalFilesPage({ searchParams }: { searchParams: { property?: string; tab?: string } }) {
  const { session, selected, properties } = await requirePortalPage(searchParams.property);
  if (!selected) return <p className="portal-empty">No project is attached yet.</p>;

  const assets = await prisma.customerHandoverAsset.findMany({
    where: { property: { orgId: session.orgId }, kind: "client_upload" },
    include: { property: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const seoRecords = await Promise.all(
    properties.filter((item) => isSeoService(item.serviceType)).map(async (property) => ({
      property,
      seo: await loadPortalSeo(session.orgId, property.id),
    }))
  );
  const pendingReviews = seoRecords.flatMap(({ property, seo }) =>
    (seo?.reviews || []).filter((review) => review.status === "published").map((review) => ({ property, review }))
  );
  const seoFiles = seoRecords.flatMap(({ property, seo }) => [
    ...(seo?.reports || []).filter((report) => report.pdfStoragePath).map((report) => ({
      id: report.id,
      name: report.pdfFileName || "SEO report",
      project: property.name,
      by: "VynTech",
      date: report.publishedAt,
      size: report.pdfByteSize || 0,
      href: `/api/portal/seo/files/${report.id}?kind=report`,
      kind: "report",
    })),
    ...(seo?.deliverables || []).map((file) => ({
      id: file.id,
      name: file.title,
      project: property.name,
      by: "VynTech",
      date: file.publishedAt,
      size: file.byteSize || 0,
      href: `/api/portal/seo/files/${file.id}`,
      kind: "report",
    })),
  ]);
  const uploadRows = assets.map((asset) => ({
    id: asset.id,
    name: asset.fileName,
    project: asset.property.name,
    by: "You",
    date: asset.createdAt,
    size: asset.byteSize,
    href: "",
    kind: "upload",
  }));
  const tab = searchParams.tab || "all";
  const rows = [...seoFiles, ...uploadRows].filter((row) => tab === "all" || row.kind === tab || (tab === "reports" && row.kind === "report") || (tab === "uploads" && row.kind === "upload"));
  const hostingNotes = properties.map((property) => hostingAccessNote(property)).filter(Boolean);

  return (
    <div className="portal-page">
      <PortalHeadline
        title={pendingReviews.length ? `${pendingReviews.length} item${pendingReviews.length === 1 ? " is" : "s are"} waiting for you` : "Files & approvals"}
        description="Approve published review requests here. Everything else we have shared is below. Invoices stay on Billing."
        actions={canUploadClientFiles(session.role) ? <PortalButton href="#upload" variant="secondary"><Plus size={16} />Upload a file</PortalButton> : null}
      />

      {pendingReviews.map(({ property, review }) => (
        <PortalCard key={review.id} title={review.pageUrl} action={canDecideSeoReview(session.role) ? null : <span className="portal-muted">View only</span>}>
          <p className="portal-muted">{property.name}</p>
          <p>{review.proposedChange}</p>
          {review.fileName ? <p className="portal-muted" style={{ marginTop: 8 }}>Attached file: <a href={`/api/portal/seo/files/${review.id}?kind=review`}>{review.fileName}</a></p> : null}
          {canDecideSeoReview(session.role) ? <SeoReviewActions reviewId={review.id} /> : <p className="portal-muted">The account owner or a technical user can approve this request.</p>}
        </PortalCard>
      ))}

      <PortalCard title="All files" action={<a className="portal-btn portal-btn-ghost" href="/api/portal/files/archive">Download everything</a>}>
        <div className="portal-tabs" style={{ marginBottom: 12 }}>
          <a className={`portal-tab${tab === "all" ? " is-active" : ""}`} href="/portal/files">All</a>
          <a className={`portal-tab${tab === "reports" ? " is-active" : ""}`} href="/portal/files?tab=reports">Reports</a>
          <a className={`portal-tab${tab === "uploads" ? " is-active" : ""}`} href="/portal/files?tab=uploads">Uploads</a>
        </div>
        {rows.length === 0 ? <p className="portal-empty">No files are available in this view yet.</p> : (
          <table className="portal-table">
            <thead>
              <tr><th>Name</th><th>Project</th><th>Shared by</th><th>Date</th><th>Size</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.kind}-${row.id}`}>
                  <td className="name">{row.name}</td>
                  <td>{row.project}</td>
                  <td>{row.by}</td>
                  <td>{formatPortalDate(row.date)}</td>
                  <td>{row.size ? formatBytes(row.size) : "—"}</td>
                  <td>
                    {row.kind === "report" ? <a className="portal-btn portal-btn-ghost" href={row.href}>Download</a> : <DownloadButton assetId={row.id} needsCode={false} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hostingNotes[0] ? <p className="portal-muted" style={{ marginTop: 12 }}>{hostingNotes[0]}</p> : null}
      </PortalCard>

      <div id="upload" className="portal-drop">
        <p className="portal-muted">Share a file with the project team, up to 15 MB. Source, database, and backups stay on the hosting control panel.</p>
        {canUploadClientFiles(session.role) ? <div style={{ marginTop: 12 }}><FileUploadForm propertyId={selected.id} /></div> : <p className="portal-empty">Your role can view files. Ask the account owner or a technical user to upload a file.</p>}
      </div>
    </div>
  );
}
