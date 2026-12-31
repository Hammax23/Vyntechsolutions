import { Plus } from "lucide-react";
import PortalDialog from "@/components/portal/PortalDialog";
import { PortalButton, PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import { canOpenSupport } from "@/lib/portal/acl";
import { daysUntil, formatPortalDate, resolvePortalProperty } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalDomainsPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, selected, properties } = await requirePortalPage(searchParams.property);
  const domains = properties.filter((item) => Boolean(item.domainName));
  const focus = resolvePortalProperty(domains, selected, "domain") || domains[0] || null;
  const expiring = domains.find((item) => {
    const days = daysUntil(item.domainExpiry);
    return item.domainName && days !== null && days <= 30;
  });

  return (
    <div className="portal-page">
      <PortalHeadline
        title="Domains"
        description={domains.length ? `${domains.length} domain record${domains.length === 1 ? "" : "s"} on this account.` : "No domain is recorded yet."}
        actions={canOpenSupport(session.role) ? (
          <PortalDialog
            title="Add or transfer a domain"
            description="Tell VynTech the domain and whether it should be registered or transferred."
            subject="Domain request"
            propertyId={focus?.id}
            trigger={<button className="portal-btn portal-btn-secondary" type="button"><Plus size={16} />Add or transfer a domain</button>}
          />
        ) : null}
      />

      {expiring ? (
        <div className="portal-alert">
          <div>
            <strong>{expiring.domainName} expires {formatPortalDate(expiring.domainExpiry)}</strong>
            <p className="portal-muted">Ask VynTech to renew this domain before the recorded expiry date.</p>
          </div>
          <div className="portal-actions">
            <PortalButton href={`/portal/support?property=${expiring.id}`} variant="secondary">Let it expire</PortalButton>
            {canOpenSupport(session.role) ? (
              <PortalDialog
                title="Renew domain"
                description={`Ask VynTech to renew ${expiring.domainName}.`}
                subject={`Renew ${expiring.domainName}`}
                propertyId={expiring.id}
                trigger={<button className="portal-btn portal-btn-primary" type="button">Renew for one year</button>}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="portal-grid-2">
        <PortalCard title="Your domains">
          {domains.length === 0 ? <p className="portal-empty">No domains are recorded yet.</p> : null}
          {domains.map((item) => {
            const days = daysUntil(item.domainExpiry);
            const renew = days !== null && days <= 30;
            return (
              <a key={item.id} href={`/portal/domains?property=${item.id}`} className="portal-need">
                <div className="copy">
                  <strong>{item.domainName || item.name}</strong>
                  <span>Renews {formatPortalDate(item.domainExpiry)}</span>
                </div>
                <PortalStatus tone={renew ? "warn" : "good"}>{renew ? "Renew" : "Active"}</PortalStatus>
              </a>
            );
          })}
        </PortalCard>
        <div className="portal-page">
          {focus ? (
            <>
              <PortalCard title={focus.domainName || focus.name} action={focus.productionUrl ? <a className="portal-btn portal-btn-ghost" href={focus.productionUrl} target="_blank" rel="noreferrer">Open website</a> : null}>
                <div className="portal-grid-4">
                  <div><p className="portal-muted">Renews</p><p>{formatPortalDate(focus.domainExpiry)}</p></div>
                  <div><p className="portal-muted">Managed by</p><p>{focus.domainManagedBy === "customer" ? "Customer" : "VynTech"}</p></div>
                  <div><p className="portal-muted">SSL certificate</p><p>{focus.sslStatus || "Not recorded"}</p></div>
                  <div><p className="portal-muted">Points to</p><p>{focus.dnsHost || focus.hostingProvider || "Not recorded"}</p></div>
                  <div><p className="portal-muted">Auto-renew</p><p>{focus.managedRenewals ? "On" : "Off"}</p></div>
                </div>
              </PortalCard>
              <PortalCard title="DNS records" action={canOpenSupport(session.role) ? <PortalButton href={`/portal/support?property=${focus.id}`} variant="ghost">Ask us to change a record</PortalButton> : null}>
                <table className="portal-table">
                  <thead><tr><th>Type</th><th>Name</th><th>Value</th><th>Used for</th></tr></thead>
                  <tbody>
                    <tr><td>NS</td><td>@</td><td>{focus.nameservers || "Not recorded"}</td><td>Nameservers</td></tr>
                    <tr><td>HOST</td><td>@</td><td>{focus.dnsHost || "Not recorded"}</td><td>DNS host</td></tr>
                    <tr><td>REG</td><td>@</td><td>{focus.registrar || "Not recorded"}</td><td>Registrar</td></tr>
                  </tbody>
                </table>
              </PortalCard>
              <PortalCard title="Email">
                <div className="portal-need">
                  <div className="copy">
                    <strong>{focus.emailProvider || "Business email"}</strong>
                    <span>{focus.emailIncluded ? (focus.mailboxes || "Mailboxes not recorded") : "Email is not included on this service."}</span>
                  </div>
                  {canOpenSupport(session.role) ? <PortalButton href={`/portal/support?property=${focus.id}`} variant="secondary">Add a mailbox</PortalButton> : null}
                </div>
              </PortalCard>
            </>
          ) : <PortalCard title="Domain details"><p className="portal-empty">Select a domain to see its records.</p></PortalCard>}
        </div>
      </div>
    </div>
  );
}
