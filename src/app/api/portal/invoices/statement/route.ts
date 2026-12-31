import { NextRequest, NextResponse } from "next/server";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalDashboard } from "@/lib/portal/dashboard";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canViewBilling(auth.session.role)) {
    return NextResponse.json({ error: "Your role cannot download invoices." }, { status: 403 });
  }
  const dashboard = await loadPortalDashboard(auth.session.orgId);
  const rows = [
    "Invoice,Status,Issued,Due,Paid,Total,Balance",
    ...dashboard.invoices.map((invoice) =>
      [
        invoice.invoiceNumber,
        invoice.status,
        invoice.issueDate.toISOString().slice(0, 10),
        invoice.dueDate ? invoice.dueDate.toISOString().slice(0, 10) : "",
        invoice.paidAt ? invoice.paidAt.toISOString().slice(0, 10) : "",
        invoice.total.toFixed(2),
        invoice.balance.toFixed(2),
      ].join(",")
    ),
  ];
  return new NextResponse(rows.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="vyntech-statement.csv"',
      "Cache-Control": "no-store",
    },
  });
}
