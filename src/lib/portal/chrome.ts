import prisma from "@/lib/prisma";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalInvoices } from "@/lib/portal/data";
import { daysUntil, formatPortalDateTime } from "@/lib/portal/format";
import type { CustomerRole } from "@/lib/portal/session";

export type PortalChrome = {
  filesBadge: number;
  domainsBadge: number;
  billingBadge: number;
  supportBadge: number;
  managerName: string;
  managerRole: string;
  appearance: "light" | "dark";
  notices: Array<{ id: string; title: string; detail: string; href: string; when: string }>;
  searchItems: Array<{ id: string; label: string; href: string; group: string }>;
  crumbs: Record<string, string>;
};

export async function loadPortalChrome(orgId: string, role: CustomerRole, userId: string): Promise<PortalChrome> {
  const [properties, reviews, support, invoices, engagement, uploads, reports, deliverables, user] = await Promise.all([
    prisma.customerProperty.findMany({
      where: { orgId },
      select: { id: true, name: true, domainName: true, domainExpiry: true, serviceType: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.seoReviewRequest.findMany({
      where: { status: "published", engagement: { orgId } },
      select: { id: true, pageUrl: true, publishedAt: true, engagement: { select: { propertyId: true } } },
      take: 8,
    }),
    prisma.customerSupportRequest.findMany({
      where: { orgId, status: { not: "closed" } },
      select: {
        id: true,
        subject: true,
        updatedAt: true,
        messages: { orderBy: { createdAt: "desc" }, take: 1, select: { authorType: true, body: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    canViewBilling(role) ? loadPortalInvoices(orgId) : Promise.resolve([]),
    prisma.seoEngagement.findFirst({
      where: { orgId },
      include: { teamLead: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.customerHandoverAsset.findMany({
      where: { property: { orgId }, kind: "client_upload" },
      select: { id: true, fileName: true, propertyId: true },
      take: 20,
    }),
    prisma.seoReport.findMany({
      where: { status: "published", engagement: { orgId } },
      select: { id: true, pdfFileName: true, month: true, publishedAt: true, summary: true, engagement: { select: { propertyId: true, property: { select: { name: true } } } } },
      take: 12,
    }),
    prisma.seoDeliverable.findMany({
      where: { status: "published", engagement: { orgId } },
      select: { id: true, title: true, engagement: { select: { propertyId: true } } },
      take: 12,
    }),
    prisma.customerUser.findUnique({ where: { id: userId }, select: { appearance: true } }),
  ]);

  const unpaid = invoices.filter((item) => item.status !== "paid");
  const expiring = properties.filter((item) => {
    const days = daysUntil(item.domainExpiry);
    return Boolean(item.domainName) && days !== null && days <= 30;
  });

  const notices = [
    ...reviews.map((item) => ({
      id: `review-${item.id}`,
      title: `Review requested for ${item.pageUrl}`,
      detail: "Approve or request changes",
      href: `/portal/files?property=${item.engagement.propertyId}`,
      when: formatPortalDateTime(item.publishedAt),
    })),
    ...unpaid.slice(0, 4).map((item) => ({
      id: `invoice-${item.id}`,
      title: `Invoice ${item.invoiceNumber} is ${item.status}`,
      detail: item.projectTitle || "Billing",
      href: `/portal/billing/${item.id}`,
      when: formatPortalDateTime(item.dueDate || item.issueDate),
    })),
    ...support.map((item) => ({
      id: `support-${item.id}`,
      title: item.messages[0]?.authorType === "staff" ? `VynTech replied to ${item.subject}` : item.subject,
      detail: item.messages[0]?.authorType === "staff" ? item.messages[0].body : "Open support request",
      href: `/portal/support?request=${item.id}`,
      when: formatPortalDateTime(item.updatedAt),
    })),
    ...reports.slice(0, 3).map((item) => ({
      id: `report-${item.id}`,
      title: `Your ${item.month} SEO report is ready`,
      detail: item.summary || item.engagement.property.name,
      href: `/portal/seo?property=${item.engagement.propertyId}`,
      when: formatPortalDateTime(item.publishedAt),
    })),
    ...expiring.map((item) => ({
      id: `domain-${item.id}`,
      title: `${item.domainName} needs renewal attention`,
      detail: "Domains",
      href: `/portal/domains?property=${item.id}`,
      when: formatPortalDateTime(item.domainExpiry),
    })),
  ];

  const crumbs: Record<string, string> = {};
  for (const item of properties) crumbs[`/portal/projects/${item.id}`] = item.name;
  for (const item of invoices) crumbs[`/portal/billing/${item.id}`] = item.invoiceNumber;

  return {
    filesBadge: reviews.length,
    domainsBadge: expiring.length,
    billingBadge: unpaid.length,
    supportBadge: support.length,
    managerName: engagement?.teamLead.name || "VynTech Solutions",
    managerRole: engagement ? "Your SEO lead" : "Your delivery team",
    appearance: user?.appearance === "dark" ? "dark" : "light",
    notices,
    crumbs,
    searchItems: [
      ...properties.map((item) => ({
        id: item.id,
        label: item.name,
        href: item.serviceType === "seo-digital-marketing" ? `/portal/seo?property=${item.id}` : `/portal/projects/${item.id}`,
        group: "Projects",
      })),
      ...invoices.map((item) => ({
        id: item.id,
        label: item.invoiceNumber,
        href: `/portal/billing/${item.id}`,
        group: "Invoices",
      })),
      ...uploads.map((item) => ({
        id: item.id,
        label: item.fileName,
        href: `/portal/files?property=${item.propertyId}`,
        group: "Files",
      })),
      ...reports.map((item) => ({
        id: item.id,
        label: item.pdfFileName || `SEO report ${item.month}`,
        href: `/portal/seo?property=${item.engagement.propertyId}`,
        group: "Files",
      })),
      ...deliverables.map((item) => ({
        id: item.id,
        label: item.title,
        href: `/portal/files?tab=reports`,
        group: "Files",
      })),
    ],
  };
}
