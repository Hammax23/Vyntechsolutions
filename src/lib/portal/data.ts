import prisma from "@/lib/prisma";
import type { PortalSessionPayload } from "@/lib/portal/session";
import { checkPropertyPayment } from "@/lib/portal/ownership";

export async function loadOrgProperties(orgId: string) {
  return prisma.customerProperty.findMany({
    where: { orgId },
    orderBy: { createdAt: "asc" },
  });
}

export async function loadSelectedProperty(orgId: string, propertyId?: string | null) {
  const properties = await loadOrgProperties(orgId);
  const selected =
    properties.find((item) => item.id === propertyId) || properties[0] || null;
  return { properties, selected };
}

export async function loadPortalInvoices(orgId: string) {
  const org = await prisma.customerOrg.findUnique({
    where: { id: orgId },
    include: { properties: { select: { projectId: true } } },
  });
  if (!org) return [];
  const projectIds = org.properties.map((item) => item.projectId).filter((id): id is string => Boolean(id));
  const billingEmail = org.billingEmail.trim();
  const invoiceMatch = [
    ...(projectIds.length ? [{ projectId: { in: projectIds } }] : []),
    ...(billingEmail ? [{ clientEmail: billingEmail, projectId: null }] : []),
  ];
  if (invoiceMatch.length === 0) return [];
  return prisma.billingInvoice.findMany({
    where: {
      deletedAt: null,
      OR: invoiceMatch,
    },
    orderBy: { issueDate: "desc" },
    take: 50,
  });
}

export async function loadPortalHome(session: PortalSessionPayload, propertyId?: string | null) {
  const org = await prisma.customerOrg.findUnique({ where: { id: session.orgId } });
  const { properties, selected } = await loadSelectedProperty(session.orgId, propertyId);
  const payment = selected ? await checkPropertyPayment(selected) : null;
  const openSupport = await prisma.customerSupportRequest.count({
    where: { orgId: session.orgId, status: { not: "closed" } },
  });
  const openTransfer = selected
    ? await prisma.customerTransferRequest.findFirst({
        where: {
          propertyId: selected.id,
          status: { notIn: ["closed", "cancelled"] },
        },
        orderBy: { createdAt: "desc" },
      })
    : null;
  return { org, properties, selected, payment, openSupport, openTransfer };
}
