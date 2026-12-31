import { NextRequest, NextResponse } from "next/server";
import { deriveBillingStatus } from "@/lib/admin/billing-invoice-status";
import { ensureBillingCheckoutUrl } from "@/lib/admin/ensure-billing-checkout";
import { COMPANY_EMAIL, COMPANY_PHONE_DISPLAY } from "@/lib/company";
import { canViewBilling } from "@/lib/portal/acl";
import { writePortalAudit } from "@/lib/portal/audit";
import { loadPortalInvoices } from "@/lib/portal/data";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canViewBilling(auth.session.role)) {
    return NextResponse.json({ error: "Your role cannot pay invoices." }, { status: 403 });
  }
  const invoices = await loadPortalInvoices(auth.session.orgId);
  const invoice = invoices.find((item) => item.id === params.id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const status = deriveBillingStatus({
    status: invoice.status,
    dueDate: invoice.dueDate,
    amountPaid: invoice.amountPaid,
    lineItems: invoice.lineItems,
    discountPercent: invoice.discountPercent,
    hstPercent: invoice.hstPercent,
  });
  if (status === "paid") {
    return NextResponse.json({ error: "This invoice is already paid." }, { status: 409 });
  }
  const origin = request.nextUrl.origin;
  const checkout = await ensureBillingCheckoutUrl({ invoiceId: invoice.id, origin });
  if (!checkout.ok) {
    const message =
      checkout.code === "not_configured"
        ? `Online payment is not available for this invoice yet. Contact ${COMPANY_EMAIL} or ${COMPANY_PHONE_DISPLAY}.`
        : checkout.error;
    return NextResponse.json({ error: message }, { status: 409 });
  }
  if (!checkout.checkoutUrl) {
    return NextResponse.json(
      { error: `Online payment is not available for this invoice yet. Contact ${COMPANY_EMAIL} or ${COMPANY_PHONE_DISPLAY}.` },
      { status: 409 }
    );
  }
  await writePortalAudit({
    orgId: auth.session.orgId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "invoice_checkout_opened",
    meta: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber },
  });
  return NextResponse.json({ checkoutUrl: checkout.checkoutUrl });
}
