import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalInvoices } from "@/lib/portal/data";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  const [org, users, properties, support, invoices, uploads] = await Promise.all([
    prisma.customerOrg.findUnique({
      where: { id: auth.session.orgId },
      select: { name: true, billingEmail: true, billingPhone: true, billingAddress: true, status: true },
    }),
    prisma.customerUser.findMany({
      where: { orgId: auth.session.orgId },
      select: { name: true, email: true, role: true, status: true, lastLoginAt: true },
    }),
    prisma.customerProperty.findMany({
      where: { orgId: auth.session.orgId },
      select: {
        name: true,
        serviceType: true,
        platformType: true,
        productionUrl: true,
        stagingUrl: true,
        domainName: true,
        domainExpiry: true,
        hostingProvider: true,
        hostingPlan: true,
        status: true,
      },
    }),
    prisma.customerSupportRequest.findMany({
      where: { orgId: auth.session.orgId },
      select: { subject: true, message: true, status: true, createdAt: true },
    }),
    canViewBilling(auth.session.role) ? loadPortalInvoices(auth.session.orgId) : Promise.resolve([]),
    prisma.customerHandoverAsset.findMany({
      where: { property: { orgId: auth.session.orgId }, kind: "client_upload" },
      select: { fileName: true, byteSize: true, createdAt: true, property: { select: { name: true } } },
    }),
  ]);
  const payload = {
    exportedAt: new Date().toISOString(),
    org,
    users,
    properties,
    support,
    invoices: invoices.map((item) => ({
      invoiceNumber: item.invoiceNumber,
      status: item.status,
      issueDate: item.issueDate,
      dueDate: item.dueDate,
      projectTitle: item.projectTitle,
    })),
    files: uploads,
  };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="vyntech-portal-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
