import { notFound } from "next/navigation";
import PayInvoiceButton from "@/components/portal/PayInvoiceButton";
import { PortalButton, PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import prisma from "@/lib/prisma";
import { calculateBillingTotals, lineAmount, type BillingLineItem } from "@/lib/admin/billing-invoice-types";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalDashboard } from "@/lib/portal/dashboard";
import { formatCad, formatPortalDate, PORTAL_ADDRESS } from "@/lib/portal/format";
import { COMPANY_EMAIL, COMPANY_PHONE_DISPLAY } from "@/lib/company";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalInvoicePage({ params }: { params: { id: string } }) {
  const { session, org } = await requirePortalPage();
  if (!canViewBilling(session.role)) {
    return <p className="portal-empty">Billing is available to the account owner, billing contact, and viewer.</p>;
  }
  const dashboard = await loadPortalDashboard(session.orgId);
  const summary = dashboard.invoices.find((item) => item.id === params.id);
  if (!summary) notFound();
  const invoice = await prisma.billingInvoice.findUnique({
    where: { id: summary.id },
    include: { events: { orderBy: { createdAt: "asc" } } },
  });
  if (!invoice) notFound();
  const lineItems = (invoice.lineItems as BillingLineItem[]) || [];
  const totals = calculateBillingTotals({
    lineItems,
    discountPercent: invoice.discountPercent,
    hstPercent: invoice.hstPercent,
    amountPaid: invoice.amountPaid,
  });

  return (
    <div className="portal-page">
      <PortalHeadline
        title={`Invoice ${invoice.invoiceNumber}`}
        description={`${invoice.projectTitle || "Account invoice"}${invoice.dueDate ? `, due ${formatPortalDate(invoice.dueDate)}` : ""}.`}
        actions={(
          <>
            <PortalButton href={`/portal/support?invoice=${invoice.id}`} variant="secondary">Ask about this invoice</PortalButton>
            <a className="portal-btn portal-btn-secondary" href={`/api/portal/invoices/${invoice.id}/pdf`}>Download PDF</a>
          </>
        )}
      />
      <div className="portal-grid-2">
        <div className="portal-invoice">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
            <strong>vyntech</strong>
            <div style={{ textAlign: "right" }}>
              <p className="portal-figure">{formatCad(totals.total)}</p>
              <p className="portal-muted">Due {formatPortalDate(invoice.dueDate)}</p>
            </div>
          </div>
          <div className="portal-grid-equal" style={{ marginTop: 24 }}>
            <div>
              <p className="portal-muted">From</p>
              <p><strong>Vyntech Solutions</strong></p>
              <p className="portal-muted">{PORTAL_ADDRESS}</p>
              <p className="portal-muted">{COMPANY_EMAIL}</p>
              <p className="portal-muted">{COMPANY_PHONE_DISPLAY}</p>
            </div>
            <div>
              <p className="portal-muted">Billed to</p>
              <p><strong>{invoice.companyName || org?.name}</strong></p>
              <p className="portal-muted">{invoice.clientName}</p>
              <p className="portal-muted">{invoice.clientAddress || org?.billingAddress || "Address not recorded"}</p>
              <p className="portal-muted">{invoice.clientEmail || org?.billingEmail}</p>
            </div>
            <div>
              <p className="portal-muted">Details</p>
              <p>Issued {formatPortalDate(invoice.issueDate)}</p>
              <p>{invoice.projectTitle || "Account invoice"}</p>
              <p>{invoice.paymentTerms || "Terms recorded on the PDF"}</p>
            </div>
          </div>
          <table className="portal-table" style={{ marginTop: 24 }}>
            <thead><tr><th>Work delivered</th><th>Quantity</th><th>Amount</th></tr></thead>
            <tbody>
              {lineItems.length === 0 ? <tr><td colSpan={3}>No line items are recorded on this invoice.</td></tr> : null}
              {lineItems.map((item, index) => (
                <tr key={`${item.description}-${index}`}>
                  <td className="name">{item.description}</td>
                  <td>{item.quantity}</td>
                  <td>{formatCad(lineAmount(item))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 16, textAlign: "right" }}>
            <p>Subtotal {formatCad(totals.subtotal)}</p>
            {totals.discount > 0 ? <p>Discount {formatCad(totals.discount)}</p> : null}
            <p>HST {invoice.hstPercent}% {formatCad(totals.hst)}</p>
            <p><strong>Total, CAD {formatCad(totals.total)}</strong></p>
          </div>
        </div>
        <div className="portal-page">
          <PortalCard title="Pay this invoice">
            <PortalStatus tone={summary.status === "paid" ? "good" : summary.status === "overdue" ? "warn" : "info"}>{summary.status}</PortalStatus>
            <p className="portal-muted" style={{ marginTop: 12 }}>Balance {formatCad(totals.balance)}. You will get a receipt by email after payment is recorded.</p>
            {summary.status !== "paid" ? (
              <div style={{ marginTop: 16 }}>
                <PayInvoiceButton invoiceId={invoice.id} checkoutUrl={invoice.checkoutUrl} amount={totals.balance} label={`Pay ${formatCad(totals.balance)}`} />
              </div>
            ) : (
              <p className="portal-muted" style={{ marginTop: 12 }}>This invoice is paid{invoice.paymentMethod ? ` by ${invoice.paymentMethod}` : ""}.</p>
            )}
            <p className="portal-muted" style={{ marginTop: 12 }}>Card checkout is collected on the secure payment page. Interac e-Transfer and bank transfer send a Support request for instructions. This portal does not store a card on file.</p>
          </PortalCard>
          <PortalCard title="History">
            <div className="portal-need"><div className="copy"><strong>Invoice issued</strong></div><span>{formatPortalDate(invoice.issueDate)}</span></div>
            {invoice.sentAt ? <div className="portal-need"><div className="copy"><strong>Invoice sent</strong></div><span>{formatPortalDate(invoice.sentAt)}</span></div> : null}
            {invoice.events.map((event) => (
              <div key={event.id} className="portal-need"><div className="copy"><strong>{event.type.replace(/_/g, " ")}</strong></div><span>{formatPortalDate(event.createdAt)}</span></div>
            ))}
            {invoice.paidAt ? <div className="portal-need"><div className="copy"><strong>Paid</strong></div><span>{formatPortalDate(invoice.paidAt)}</span></div> : null}
          </PortalCard>
        </div>
      </div>
    </div>
  );
}
