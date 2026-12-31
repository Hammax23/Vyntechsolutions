import Link from "next/link";
import { Download } from "lucide-react";
import PayInvoiceButton from "@/components/portal/PayInvoiceButton";
import { PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalDashboard } from "@/lib/portal/dashboard";
import { formatCad, formatPortalDate, isSeoService } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalBillingPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session } = await requirePortalPage(searchParams.property);
  if (!canViewBilling(session.role)) {
    return (
      <div className="portal-page">
        <PortalHeadline title="Billing" />
        <PortalCard title="Invoices"><p className="portal-empty">Billing is available to the account owner, billing contact, and viewer.</p></PortalCard>
      </div>
    );
  }

  const dashboard = await loadPortalDashboard(session.orgId);
  const unpaid = dashboard.invoices.filter((item) => item.status !== "paid");
  const paid = dashboard.invoices.filter((item) => item.status === "paid");
  const overdue = unpaid.filter((item) => item.status === "overdue");
  const firstUnpaid = unpaid[0];
  const contracted = dashboard.projects.reduce((sum, item) => sum + item.budget, 0);
  const invoiced = dashboard.invoices.reduce((sum, item) => sum + item.total, 0);
  const paidTotal = paid.reduce((sum, item) => sum + item.total, 0);

  return (
    <div className="portal-page">
      <PortalHeadline
        title={`${formatCad(dashboard.outstandingBalance)} outstanding`}
        description={unpaid.length ? `${unpaid.length} open invoice${unpaid.length === 1 ? "" : "s"}. All amounts in CAD.` : "No open invoices are linked to this account."}
        actions={(
          <>
            <a className="portal-btn portal-btn-secondary" href="/api/portal/invoices/statement"><Download size={16} />Download statement</a>
            {firstUnpaid ? (
              <PayInvoiceButton
                invoiceId={firstUnpaid.id}
                checkoutUrl={firstUnpaid.checkoutUrl}
                amount={dashboard.outstandingBalance}
                invoices={unpaid.map((item) => ({ id: item.id, invoiceNumber: item.invoiceNumber, balance: item.balance, checkoutUrl: item.checkoutUrl }))}
                label={unpaid.length > 1 ? `Pay ${unpaid.length} invoices` : "Pay invoice"}
              />
            ) : null}
          </>
        )}
      />

      {overdue.length > 0 ? (
        <div className="portal-alert">
          <div>
            <strong>{overdue.length} invoice{overdue.length === 1 ? " is" : "s are"} overdue</strong>
            <p className="portal-muted">Pay the overdue balance to keep delivery and hosting records current.</p>
          </div>
          <PayInvoiceButton invoiceId={overdue[0].id} checkoutUrl={overdue[0].checkoutUrl} amount={overdue[0].balance} label="Pay overdue" />
        </div>
      ) : null}

      <div className="portal-grid-2">
        <PortalCard title="Open invoices">
          {unpaid.length === 0 ? <p className="portal-empty">No unpaid invoices are linked to this account.</p> : (
            <table className="portal-table">
              <thead><tr><th>Invoice</th><th>Due</th><th>Amount</th><th /></tr></thead>
              <tbody>
                {unpaid.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <Link href={`/portal/billing/${invoice.id}`}>
                        <div className="name">{invoice.invoiceNumber}</div>
                        <div className="sub">{invoice.projectTitle || "Account invoice"}</div>
                      </Link>
                    </td>
                    <td><PortalStatus tone={invoice.status === "overdue" ? "warn" : "info"}>{formatPortalDate(invoice.dueDate)}</PortalStatus></td>
                    <td>{formatCad(invoice.balance)}</td>
                    <td><PayInvoiceButton invoiceId={invoice.id} checkoutUrl={invoice.checkoutUrl} amount={invoice.balance} label="Pay" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </PortalCard>
        <PortalCard title="Payment method">
          <p className="portal-empty">Card details are collected on the secure payment page when you pay an invoice. This portal does not store a card on file.</p>
          <div className="portal-need" style={{ marginTop: 12 }}>
            <div className="copy"><strong>Pay automatically</strong><span>Charge monthly services on the due date</span></div>
            <span className="portal-muted">Off</span>
          </div>
          <p className="portal-muted" style={{ marginTop: 12 }}>Monthly services are invoiced, and you pay each invoice from this page. Recurring card charges are not enabled.</p>
        </PortalCard>
      </div>

      <div className="portal-grid-2">
        <PortalCard title="Project budgets" action={<span className="portal-muted">{formatCad(invoiced)} of {formatCad(contracted)} invoiced</span>}>
          {dashboard.projects.filter((item) => !isSeoService(item.serviceType)).map((project) => (
            <div key={project.id} className="portal-need">
              <div className="copy"><strong>{project.name}</strong><span>{project.budget > 0 ? `${formatCad(project.budget)} recorded` : project.paymentDetail}</span></div>
              <div style={{ minWidth: 120 }}>
                <div className="portal-progress"><span style={{ width: `${project.budget > 0 ? Math.min(100, Math.round((dashboard.invoices.filter((item) => item.projectId === project.projectId).reduce((sum, item) => sum + item.total, 0) / project.budget) * 100)) : project.paymentPaid ? 100 : 0}%` }} /></div>
                <div className="sub">{project.budget > 0 ? `${formatCad(dashboard.invoices.filter((item) => item.projectId === project.projectId).reduce((sum, item) => sum + item.total, 0))} of ${formatCad(project.budget)}` : project.paymentDetail}</div>
              </div>
              <PortalStatus tone={project.paymentPaid ? "good" : "info"}>{project.paymentPaid ? "Paid" : "Open"}</PortalStatus>
            </div>
          ))}
        </PortalCard>
        <PortalCard title="Monthly services">
          {dashboard.projects.filter((item) => isSeoService(item.serviceType) || item.managedMaintenance).length === 0 ? (
            <p className="portal-empty">No monthly service is attached yet.</p>
          ) : null}
          {dashboard.projects.filter((item) => isSeoService(item.serviceType) || item.managedMaintenance).map((project) => {
            const latest = dashboard.invoices.find((item) => item.projectId && item.projectId === project.projectId);
            return (
              <div key={project.id} className="portal-need">
                <div className="copy"><strong>{project.name}</strong><span>Renews {formatPortalDate(project.nextRenewalAt)}</span></div>
                <span>{latest ? formatCad(latest.total) : "Not invoiced yet"}</span>
              </div>
            );
          })}
          <p className="portal-muted" style={{ marginTop: 12 }}>HST 13% is added on invoices. Recurring amounts appear here when a monthly invoice is issued.</p>
        </PortalCard>
      </div>

      <PortalCard title="Paid invoices" action={<span className="portal-muted">{formatCad(paidTotal)} recorded</span>}>
        {paid.length === 0 ? <p className="portal-empty">No paid invoices are linked to this account yet.</p> : (
          <table className="portal-table">
            <thead><tr><th>Invoice</th><th>For</th><th>Paid on</th><th>Method</th><th>Amount</th><th /></tr></thead>
            <tbody>
              {paid.map((invoice) => (
                <tr key={invoice.id}>
                  <td><Link className="name" href={`/portal/billing/${invoice.id}`}>{invoice.invoiceNumber}</Link></td>
                  <td>{invoice.projectTitle || "Account invoice"}</td>
                  <td>{formatPortalDate(invoice.paidAt)}</td>
                  <td>{invoice.paymentMethod || "Recorded"}</td>
                  <td>{formatCad(invoice.total)}</td>
                  <td><a className="portal-btn portal-btn-ghost" href={`/api/portal/invoices/${invoice.id}/pdf`}>Download</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </PortalCard>
    </div>
  );
}
