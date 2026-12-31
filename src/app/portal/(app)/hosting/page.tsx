import { Plus, Terminal } from "lucide-react";
import PortalDialog from "@/components/portal/PortalDialog";
import { PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import { canOpenSupport } from "@/lib/portal/acl";
import { formatPortalDate, hostingAccessNote, isSeoService, portalInitials, roleLabel, serviceUsesHosting } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PortalHostingPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, properties } = await requirePortalPage(searchParams.property);
  const sites = properties.filter((item) => !isSeoService(item.serviceType) && serviceUsesHosting(item.serviceType));
  const focus = sites[0];
  const note = focus ? hostingAccessNote(focus) : null;
  const users = await prisma.customerUser.findMany({
    where: { orgId: session.orgId, status: { not: "disabled" } },
    select: { id: true, name: true, role: true },
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="portal-page">
      <PortalHeadline
        title="Hosting"
        description={focus?.lastBackupAt ? `Last backup recorded ${formatPortalDate(focus.lastBackupAt)}.` : "Hosting records for the sites VynTech manages with you."}
        actions={(
          <>
            {canOpenSupport(session.role) ? (
              <PortalDialog
                title="Open server panel"
                description="Ask VynTech for hosting control panel access or a password reset."
                subject="Server panel access"
                propertyId={focus?.id}
                trigger={<button className="portal-btn portal-btn-secondary" type="button"><Terminal size={16} />Open server panel</button>}
              />
            ) : null}
            {canOpenSupport(session.role) ? (
              <PortalDialog
                title="Add a developer"
                description="Name the developer and which site they should access."
                subject="Add a developer"
                propertyId={focus?.id}
                trigger={<button className="portal-btn portal-btn-primary" type="button"><Plus size={16} />Add a developer</button>}
              />
            ) : null}
          </>
        )}
      />

      <div className="portal-grid-4">
        <div className="portal-metric"><div className="label">Uptime</div><div className="value">Not measured</div><div className="hint">Live monitoring is not connected</div></div>
        <div className="portal-metric"><div className="label">Response time</div><div className="value">Not measured</div></div>
        <div className="portal-metric"><div className="label">Provider</div><div className="value">{focus?.hostingProvider || "Not recorded"}</div></div>
        <div className="portal-metric"><div className="label">Plan</div><div className="value">{focus?.hostingPlan || "Not recorded"}</div></div>
      </div>
      <div className="portal-grid-2">
        <PortalCard title="Recorded hosting">
          <p className="portal-empty">Live uptime, response time, and visit counts are not measured in this portal. The records below are the hosting details VynTech has saved for your sites.</p>
        </PortalCard>
        <PortalCard title="Server usage">
          <div className="portal-need"><div className="copy"><strong>Provider</strong></div><span>{focus?.hostingProvider || "Not recorded"}</span></div>
          <div className="portal-need"><div className="copy"><strong>Plan</strong></div><span>{focus?.hostingPlan || "Not recorded"}</span></div>
          <div className="portal-need"><div className="copy"><strong>Renewal</strong></div><span>{formatPortalDate(focus?.hostingRenewalAt)}</span></div>
          <div className="portal-need"><div className="copy"><strong>Auto-renew</strong></div><span>{focus?.managedRenewals ? "Managed by VynTech" : "Not managed"}</span></div>
        </PortalCard>
      </div>

      <div className="portal-grid-2">
        <div className="portal-page">
          <PortalCard title="Sites">
            {sites.length === 0 ? <p className="portal-empty">No hosted sites are attached yet.</p> : (
              <table className="portal-table">
                <thead><tr><th>Site</th><th>Platform</th><th>Status</th></tr></thead>
                <tbody>
                  {sites.map((site) => (
                    <tr key={site.id}>
                      <td><div className="name">{site.productionUrl || site.name}</div><div className="sub">{site.name}</div></td>
                      <td>{site.hostingProvider || site.platformType}</td>
                      <td><PortalStatus tone={site.serviceSuspended ? "bad" : "good"}>{site.serviceSuspended ? "Suspended" : "Recorded"}</PortalStatus></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PortalCard>
          <PortalCard title="SSL and backups">
            {sites.map((site) => (
              <div key={site.id} className="portal-need">
                <div className="copy"><strong>{site.name}</strong><span>SSL {site.sslStatus || "not recorded"} · backup {site.lastBackupStatus || "not recorded"}</span></div>
                <span className="portal-muted">{formatPortalDate(site.lastBackupAt)}</span>
              </div>
            ))}
          </PortalCard>
        </div>
        <div className="portal-page">
          <PortalCard title="Backups">
            <div className="portal-need"><div className="copy"><strong>Schedule</strong></div><span>{focus?.backupSchedule || "Not recorded"}</span></div>
            <div className="portal-need"><div className="copy"><strong>Kept for</strong></div><span>{focus?.backupRetention || "Not recorded"}</span></div>
            <div className="portal-need"><div className="copy"><strong>Last restore test</strong></div><span>{formatPortalDate(focus?.lastRestoreTestAt)}</span></div>
            {note ? <p className="portal-muted" style={{ marginTop: 12 }}>{note}</p> : null}
          </PortalCard>
          <PortalCard title="Who has access">
            {users.map((user) => (
              <div key={user.id} className="portal-need">
                <span className="portal-avatar client">{portalInitials(user.name)}</span>
                <div className="copy"><strong>{user.name}</strong><span>{roleLabel(user.role)}</span></div>
              </div>
            ))}
            <p className="portal-muted" style={{ marginTop: 12 }}>Hosting panel access is issued by VynTech and is not downloaded from this portal.</p>
          </PortalCard>
        </div>
      </div>
    </div>
  );
}
