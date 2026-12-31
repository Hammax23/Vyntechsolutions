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

const CUSTOMER_INVOICE_STATUSES = ["sent", "paid", "overdue"];

export async function loadPortalInvoices(orgId: string) {
  const org = await prisma.customerOrg.findUnique({
    where: { id: orgId },
    include: {
      properties: { select: { projectId: true } },
      users: { select: { email: true } },
      seoEngagements: { select: { workflowProjectId: true } },
    },
  });
  if (!org) return [];
  const projectIds = Array.from(
    new Set(
      [
        ...org.properties.map((item) => item.projectId),
        ...org.seoEngagements.map((item) => item.workflowProjectId),
      ].filter((id): id is string => Boolean(id))
    )
  );
  const emails = Array.from(
    new Set(
      [org.billingEmail, ...org.users.map((user) => user.email)]
        .map((email) => email.trim())
        .filter(Boolean)
    )
  );
  const emailMatch = emails.flatMap((email) => [
    { clientEmail: { equals: email, mode: "insensitive" as const } },
    { sentTo: { equals: email, mode: "insensitive" as const } },
  ]);
  const invoiceMatch = [
    ...(projectIds.length ? [{ projectId: { in: projectIds } }] : []),
    ...(emailMatch.length
      ? [
          {
            AND: [
              { OR: emailMatch },
              {
                OR: [{ projectId: null }, ...(projectIds.length ? [{ projectId: { in: projectIds } }] : [])],
              },
            ],
          },
        ]
      : []),
  ];
  if (invoiceMatch.length === 0) return [];
  return prisma.billingInvoice.findMany({
    where: {
      deletedAt: null,
      status: { in: CUSTOMER_INVOICE_STATUSES },
      OR: invoiceMatch,
    },
    orderBy: { issueDate: "desc" },
  });
}

export async function loadPortalHome(session: PortalSessionPayload, propertyId?: string | null) {
  const org = await prisma.customerOrg.findUnique({ where: { id: session.orgId } });
  const { properties, selected } = await loadSelectedProperty(session.orgId, propertyId);
  const payment = selected ? await checkPropertyPayment(selected) : null;
  const openSupport = await prisma.customerSupportRequest.count({
    where: { orgId: session.orgId, status: { not: "closed" } },
  });
  return { org, properties, selected, payment, openSupport };
}
