import Link from "next/link";
import { ExternalLink, MessageSquare } from "lucide-react";
import { DownloadButton, FileUploadForm } from "@/components/portal/PortalActions";
import { PortalButton, PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import prisma from "@/lib/prisma";
import { canUploadClientFiles, canViewBilling } from "@/lib/portal/acl";
import { loadPortalDashboard } from "@/lib/portal/dashboard";
import { formatBytes, formatCad, formatPortalDate, hostingAccessNote, isSeoService, platformLabel, portalInitials, serviceLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PortalProjectDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { tab?: string };
}) {
  const { session, properties } = await requirePortalPage(params.id);
  const project = properties.find((item) => item.id === params.id);
  if (!project) notFound();
  if (isSeoService(project.serviceType)) redirect(`/portal/seo?property=${project.id}`);

  const dashboard = await loadPortalDashboard(session.orgId);
  const card = dashboard.projects.find((item) => item.id === project.id);
  const tab = searchParams.tab || "milestones";
  const files = await prisma.customerHandoverAsset.findMany({
    where: { propertyId: project.id, kind: "client_upload" },
    orderBy: { createdAt: "desc" },
  });
  const invoices = dashboard.invoices.filter((item) => item.projectId && item.projectId === project.projectId);
  const milestones = dashboard.milestones.filter((item) => item.projectId === project.projectId);
  const showBilling = canViewBilling(session.role);
  const hostingNote = hostingAccessNote(project);
  const progress = card?.stage.progress ?? 0;
  const linked = project.projectId
    ? await prisma.project.findUnique({
        where: { id: project.projectId },
        include: {
          phaseChecks: { orderBy: [{ phase: "asc" }, { sortOrder: "asc" }] },
          clientUpdates: { where: { kind: "client", status: "sent" }, orderBy: { createdAt: "desc" } },
          teamRoster: { include: { staffUser: { select: { name: true, role: true } } } },
        },
      })
    : null;
  const delivered = (card?.stage.steps || []).filter((step) => step.state === "done").length;
  const totalSteps = card?.stage.steps.length || 0;
  const invoiced = invoices.reduce((sum, item) => sum + item.total, 0);
  const paid = invoices.reduce((sum, item) => sum + item.amountPaid, 0);
  const left = Math.max(0, (card?.budget || 0) - invoiced);
  const paidMilestones = milestones.filter((item) => item.status === "paid").length;
  const openInvoice = invoices.find((item) => item.status !== "paid");
  const decisions = Array.isArray(linked?.phaseGates) ? linked?.phaseGates as Array<{ phase?: string; note?: string; signedOffAt?: string }> : [];
  const nextDue = milestones.find((item) => item.status !== "paid");

  return (
    <div className="portal-page">
      <PortalHeadline
        title={project.name}
        description={`${card?.stage.label || "Delivery stage pending"}${card?.deadline ? ` for ${formatPortalDate(card.deadline)}` : ""}. ${delivered} of ${totalSteps || 0} milestones delivered.`}
        actions={(
          <>
            <PortalButton href={`/portal/support?property=${project.id}`} variant="secondary"><MessageSquare size={16} />Message the team</PortalButton>
            {project.stagingUrl || project.productionUrl ? (
              <a className="portal-btn portal-btn-primary" href={project.stagingUrl || project.productionUrl || "#"} target="_blank" rel="noreferrer">
                <ExternalLink size={16} />Open {project.stagingUrl ? "staging site" : "live site"}
              </a>
            ) : null}
          </>
        )}
      />

      <div className="portal-tabs">
        {[
          ["milestones", "Milestones"],
          ["files", "Files"],
          ["budget", "Budget"],
          ["updates", "Updates"],
        ].map(([key, label]) => (
          <Link key={key} href={`/portal/projects/${project.id}?tab=${key}`} className={`portal-tab${tab === key ? " is-active" : ""}`}>{label}</Link>
        ))}
      </div>

      {tab === "files" ? (
        <>
          <PortalCard title="Files in this project" action={<span className="portal-muted">{files.length} file{files.length === 1 ? "" : "s"}{files.length ? `, ${formatBytes(files.reduce((sum, item) => sum + item.byteSize, 0))}` : ""}</span>}>
            {files.length === 0 ? <p className="portal-empty">No client files have been uploaded for this project yet.</p> : (
              <table className="portal-table">
                <thead><tr><th>Name</th><th>Shared by</th><th>Date</th><th>Size</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {files.slice(0, 8).map((file) => (
                    <tr key={file.id}>
                      <td className="name">{file.fileName}</td>
                      <td>You</td>
                      <td>{formatPortalDate(file.createdAt)}</td>
                      <td>{formatBytes(file.byteSize)}</td>
                      <td><PortalStatus tone="neutral">For reference</PortalStatus></td>
                      <td><DownloadButton assetId={file.id} needsCode={false} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {files.length > 8 ? <p className="portal-muted" style={{ marginTop: 12 }}>Show {files.length - 8} older files on Files & approvals.</p> : null}
            {hostingNote ? <p className="portal-muted" style={{ marginTop: 12 }}>{hostingNote}</p> : null}
          </PortalCard>
          {canUploadClientFiles(session.role) ? (
            <div className="portal-drop">
              <p className="portal-muted">Drop or choose a file to share with the project team, up to 15 MB.</p>
              <div style={{ marginTop: 12 }}><FileUploadForm propertyId={project.id} /></div>
            </div>
          ) : null}
        </>
      ) : null}

      {tab === "budget" ? (
        <>
          {!showBilling ? <PortalCard title="Budget"><p className="portal-empty">Budget is available to the account owner, billing contact, and viewer.</p></PortalCard> : (
            <>
              <div className="portal-grid-4">
                <div className="portal-metric"><div className="label">Fixed price</div><div className="value">{card?.budget ? formatCad(card.budget) : "Not recorded"}</div><div className="hint">Plus HST</div></div>
                <div className="portal-metric"><div className="label">Invoiced</div><div className="value">{formatCad(invoiced)}</div><div className="hint">{paidMilestones} of {milestones.length || 0} payments</div></div>
                <div className="portal-metric"><div className="label">Paid</div><div className="value">{formatCad(paid)}</div><div className="hint">{openInvoice ? `${openInvoice.invoiceNumber} is open` : "No open invoice"}</div></div>
                <div className="portal-metric"><div className="label">Left to invoice</div><div className="value">{card?.budget ? formatCad(left) : "Not recorded"}</div><div className="hint">{Math.max(0, milestones.length - paidMilestones)} payment{milestones.length - paidMilestones === 1 ? "" : "s"}</div></div>
              </div>
              <PortalCard title="Payment plan" action={<span className="portal-muted">One payment for each milestone</span>}>
                {milestones.length === 0 ? <p className="portal-empty">No payment milestones are recorded yet.</p> : (
                  <table className="portal-table">
                    <thead><tr><th>Milestone</th><th>Delivered</th><th>Invoice</th><th>Amount before HST</th><th>Status</th></tr></thead>
                    <tbody>
                      {milestones.map((item) => {
                        const invoice = invoices.find((row) => row.projectTitle?.includes(item.label) || false);
                        return (
                          <tr key={item.id}>
                            <td className="name">{item.label}</td>
                            <td>{formatPortalDate(item.paidAt || item.dueDate)}</td>
                            <td>{invoice ? <Link href={`/portal/billing/${invoice.id}`}>{invoice.invoiceNumber}</Link> : "Not sent yet"}</td>
                            <td>{item.amount > 0 ? formatCad(item.amount) : "Recorded"}</td>
                            <td><PortalStatus tone={item.status === "paid" ? "good" : item.status === "due" ? "warn" : "neutral"}>{item.status === "paid" ? "Paid" : item.status === "due" ? `Due ${formatPortalDate(item.dueDate)}` : "Upcoming"}</PortalStatus></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </PortalCard>
              <PortalCard title="Extra work" action={<PortalButton href={`/portal/support?property=${project.id}`} variant="ghost">Ask for a change</PortalButton>}>
                <p className="portal-empty">Nothing extra is recorded. Work outside the agreed scope gets its own quote, and work starts after you approve it.</p>
              </PortalCard>
            </>
          )}
        </>
      ) : null}

      {tab === "updates" ? (
        <div className="portal-grid-2">
          <PortalCard title="Weekly updates" action={<span className="portal-muted">Every Monday</span>}>
            {(linked?.clientUpdates.length || 0) === 0 ? <p className="portal-empty">The next published update will appear here.</p> : null}
            {linked?.clientUpdates.slice(0, 3).map((update) => (
              <div key={update.id} className="portal-need" style={{ alignItems: "flex-start" }}>
                <span className="portal-avatar vyntech">{portalInitials(update.sentBy)}</span>
                <div className="copy">
                  <strong>{update.sentBy} · {formatPortalDate(update.createdAt)}</strong>
                  <span>{update.subject}</span>
                  {update.messageNote ? <p style={{ marginTop: 8 }}>{update.messageNote}</p> : null}
                </div>
              </div>
            ))}
            {(linked?.clientUpdates.length || 0) > 3 ? (
              <div style={{ marginTop: 12 }}>
                {linked?.clientUpdates.slice(3).map((update) => (
                  <div key={update.id} className="portal-need" style={{ alignItems: "flex-start" }}>
                    <span className="portal-avatar vyntech">{portalInitials(update.sentBy)}</span>
                    <div className="copy">
                      <strong>{update.sentBy} · {formatPortalDate(update.createdAt)}</strong>
                      <span>{update.subject}</span>
                      {update.messageNote ? <p style={{ marginTop: 8 }}>{update.messageNote}</p> : null}
                    </div>
                  </div>
                ))}
                <p className="portal-muted">Older updates</p>
              </div>
            ) : null}
            <div style={{ marginTop: 12 }}>
              <PortalButton href={`/portal/support?property=${project.id}`} variant="secondary">Reply</PortalButton>
            </div>
          </PortalCard>
          <PortalCard title="Decisions" action={<span className="portal-muted">Agreed with you</span>}>
            {decisions.length === 0 ? <p className="portal-empty">Signed-off phase decisions appear here after VynTech records them.</p> : null}
            {decisions.map((item, index) => (
              <div key={`${item.phase}-${index}`} className="portal-need">
                <div className="copy">
                  <strong>{item.note || item.phase || "Decision"}</strong>
                  <span>{item.signedOffAt ? formatPortalDate(item.signedOffAt) : "Recorded"}</span>
                </div>
              </div>
            ))}
          </PortalCard>
        </div>
      ) : null}

      {tab === "milestones" || !["files", "budget", "updates"].includes(tab) ? (
        <div className="portal-grid-2">
          <div className="portal-page">
            <PortalCard title="Milestones" action={<span className="portal-muted">{card?.stage.progress == null ? "Pending" : `${progress}% complete`}</span>}>
              <div className="portal-progress" style={{ marginBottom: 16 }}><span style={{ width: `${progress}%` }} /></div>
              {(card?.stage.steps || []).map((step) => {
                const checks = (linked?.phaseChecks || []).filter((item) => item.phase === step.key);
                const doneCount = checks.filter((item) => item.done).length;
                return (
                  <div key={step.key}>
                    <div className="portal-need">
                      <span className="portal-avatar vyntech">{step.state === "done" ? "✓" : step.state === "current" ? "•" : ""}</span>
                      <div className="copy">
                        <strong>{step.label}</strong>
                        <span>{step.state === "current" && checks.length ? `${doneCount} of ${checks.length} tasks done` : step.note}</span>
                      </div>
                      <PortalStatus tone={step.state === "done" ? "good" : step.state === "current" ? "info" : "neutral"}>
                        {step.state === "done" ? "Delivered" : step.state === "current" ? "In progress" : "Upcoming"}
                      </PortalStatus>
                    </div>
                    {step.state === "current" ? checks.slice(0, 6).map((check) => (
                      <div key={check.id} className="portal-need" style={{ paddingLeft: 44 }}>
                        <div className="copy"><strong>{check.label}</strong></div>
                        <PortalStatus tone={check.done ? "good" : "info"}>{check.done ? "Done" : "In progress"}</PortalStatus>
                      </div>
                    )) : null}
                  </div>
                );
              })}
              {card?.stage.empty ? <p className="portal-empty">Delivery stage pending. VynTech will publish the timeline when the project is linked.</p> : null}
            </PortalCard>
            <PortalCard title="This week">
              <p>{linked?.clientUpdates[0]?.messageNote || card?.stage.note || "The next published update will appear here."}</p>
              <div style={{ marginTop: 16 }}>
                <PortalButton href={`/portal/support?property=${project.id}`} variant="secondary">Reply</PortalButton>
              </div>
            </PortalCard>
          </div>
          <div className="portal-page">
            {showBilling ? (
              <PortalCard title="Budget">
                <p className="portal-figure">{card?.budget ? formatCad(card.budget) : (card?.paymentPaid ? "Paid" : "Open")}</p>
                <p className="portal-muted">{card?.budget ? `Left to invoice ${formatCad(left)}` : card?.paymentDetail}</p>
                <div className="portal-need"><div className="copy"><strong>Invoiced</strong></div><span>{formatCad(invoiced)}</span></div>
                <div className="portal-need"><div className="copy"><strong>Paid</strong></div><span>{formatCad(paid)}</span></div>
              </PortalCard>
            ) : null}
            <PortalCard title="Next milestone">
              <p className="portal-muted">{nextDue ? `${nextDue.label} · due ${formatPortalDate(nextDue.dueDate)}` : "No upcoming payment milestone is recorded."}</p>
            </PortalCard>
            <PortalCard title="Team">
              {(linked?.teamRoster.length || 0) === 0 ? <p className="portal-muted">The assigned VynTech team appears here when the project roster is saved.</p> : null}
              {linked?.teamRoster.map((member) => (
                <div key={member.id} className="portal-need">
                  <span className="portal-avatar vyntech">{portalInitials(member.staffUser.name)}</span>
                  <div className="copy"><strong>{member.staffUser.name}</strong><span>{member.staffUser.role.replace("_", " ")}</span></div>
                </div>
              ))}
            </PortalCard>
            <PortalCard title="Environments">
              <div className="portal-need">
                <div className="copy"><strong>Staging</strong><span>{project.stagingUrl || "Not recorded"}</span></div>
                <PortalStatus tone={project.stagingUrl ? "good" : "neutral"}>{project.stagingUrl ? "Recorded" : "Not live"}</PortalStatus>
              </div>
              <div className="portal-need">
                <div className="copy"><strong>Production</strong><span>{project.productionUrl || "Not recorded"}</span></div>
                <PortalStatus tone={project.productionUrl ? "good" : "neutral"}>{project.productionUrl ? "Recorded" : "Not live"}</PortalStatus>
              </div>
            </PortalCard>
            <PortalCard title="Project details">
              <p className="portal-muted">{serviceLabel(project.serviceType)} · {platformLabel(project.platformType)}</p>
            </PortalCard>
          </div>
        </div>
      ) : null}
    </div>
  );
}
