import { LockedNote, PortalCard, PortalRow } from "@/components/portal/PortalCard";
import { calculateBillingTotals, type BillingLineItem } from "@/lib/admin/billing-invoice-types";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalInvoices } from "@/lib/portal/data";
import { formatCad, formatPortalDate, statusLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalBillingPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, selected } = await requirePortalPage(searchParams.property);
  if (!canViewBilling(session.role)) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-slate-900">Billing</h1>
        <PortalCard title="Invoices and renewals">
          <LockedNote>Billing is available to the account owner, billing contact, and viewer.</LockedNote>
        </PortalCard>
      </div>
    );
  }
  const invoices = await loadPortalInvoices(session.orgId);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Billing</h1>
      <PortalCard title="Invoices and renewals">
        <PortalRow label="Hosting renewal" value={formatPortalDate(selected?.hostingRenewalAt)} />
        <PortalRow label="Domain expiry" value={formatPortalDate(selected?.domainExpiry)} />
        <PortalRow label="Email renewal" value={formatPortalDate(selected?.emailRenewalAt)} />
        <PortalRow label="Maintenance" value={selected?.managedMaintenance ? "Active" : "Not subscribed"} />
      </PortalCard>
      <PortalCard title="Invoice history">
        {invoices.length === 0 ? <p>No invoices are linked to this account yet.</p> : null}
        {invoices.map((invoice) => {
          const totals = calculateBillingTotals({
            lineItems: (invoice.lineItems as BillingLineItem[]) || [],
            discountPercent: invoice.discountPercent,
            hstPercent: invoice.hstPercent,
            amountPaid: invoice.amountPaid,
          });
          return (
            <div key={invoice.id} className="border-b border-slate-100 py-3">
              <PortalRow label={invoice.invoiceNumber} value={`${statusLabel(invoice.status)} · ${formatCad(totals.total)}`} />
              <PortalRow label="Issued" value={formatPortalDate(invoice.issueDate)} />
              <PortalRow label="Balance" value={formatCad(totals.balance)} />
              <div className="mt-2 flex flex-wrap gap-3">
                <a className="text-sm font-medium text-[#0055FF]" href={`/api/portal/invoices/${invoice.id}/pdf`}>
                  Download PDF
                </a>
                {invoice.checkoutUrl && invoice.status !== "paid" ? (
                  <a className="text-sm font-medium text-[#0055FF]" href={invoice.checkoutUrl}>
                    Pay invoice
                  </a>
                ) : null}
              </div>
            </div>
          );
        })}
      </PortalCard>
    </div>
  );
}
