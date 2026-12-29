import { NextRequest, NextResponse } from "next/server";
import { canViewBilling } from "@/lib/portal/acl";
import { writePortalAudit } from "@/lib/portal/audit";
import { loadPortalInvoices } from "@/lib/portal/data";
import { requirePortalApi } from "@/lib/portal/require";
import { mapBillingInvoice, type BillingInvoiceRecord } from "@/lib/admin/billing-invoice-map";
import { renderBillingInvoicePdf } from "@/lib/admin/render-billing-invoice-pdf";
import { SITE_URL } from "@/lib/company";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canViewBilling(auth.session.role)) {
    return NextResponse.json({ error: "Your role cannot download invoices." }, { status: 403 });
  }
  const invoices = await loadPortalInvoices(auth.session.orgId);
  const invoice = invoices.find((item) => item.id === params.id);
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const origin = process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;
  const pdfBuffer = await renderBillingInvoicePdf(mapBillingInvoice(invoice as BillingInvoiceRecord), origin);
  await writePortalAudit({
    orgId: auth.session.orgId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "invoice_pdf_downloaded",
    meta: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber },
  });
  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="VynTech-Invoice-${invoice.invoiceNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
