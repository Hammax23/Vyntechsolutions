import { deriveBillingStatus } from "@/lib/admin/billing-invoice-status";
import prisma from "@/lib/prisma";
import { loadPortalInvoices } from "@/lib/portal/data";
import {
  isHostedStorePlatform,
  isSeoService,
  serviceUsesBackup,
  serviceUsesDomain,
  serviceUsesEmail,
  serviceUsesHosting,
} from "@/lib/portal/format";

export type PaymentCheck = {
  paid: boolean;
  detail: string;
  invoiceRefs: string[];
};

function invoicePaid(invoice: {
  status: string;
  dueDate: Date | null;
  amountPaid: number;
  lineItems: unknown;
  discountPercent: number;
  hstPercent: number;
}): boolean {
  return (
    deriveBillingStatus({
      status: invoice.status,
      dueDate: invoice.dueDate,
      amountPaid: invoice.amountPaid,
      lineItems: invoice.lineItems,
      discountPercent: invoice.discountPercent,
      hstPercent: invoice.hstPercent,
    }) === "paid"
  );
}

type PortalInvoiceRecord = Awaited<ReturnType<typeof loadPortalInvoices>>[number];

export type PaymentContext = {
  invoices: PortalInvoiceRecord[];
  websiteProjectIds: string[];
  seoWorkflowProjectIds: string[];
  deliveryPropertyCount: number;
};

export async function loadPaymentContext(orgId: string): Promise<PaymentContext> {
  const [invoices, properties, engagements] = await Promise.all([
    loadPortalInvoices(orgId),
    prisma.customerProperty.findMany({
      where: { orgId },
      select: { projectId: true, serviceType: true },
    }),
    prisma.seoEngagement.findMany({
      where: { orgId },
      select: { workflowProjectId: true },
    }),
  ]);
  return {
    invoices,
    websiteProjectIds: properties.map((item) => item.projectId).filter((id): id is string => Boolean(id)),
    seoWorkflowProjectIds: engagements.map((item) => item.workflowProjectId),
    deliveryPropertyCount: properties.filter((item) => !isSeoService(item.serviceType)).length,
  };
}

function invoicesForProperty(
  property: { projectId: string | null; serviceType?: string | null },
  context: PaymentContext
): PortalInvoiceRecord[] {
  if (isSeoService(property.serviceType)) {
    return context.invoices.filter((invoice) => {
      if (!invoice.projectId) return true;
      if (context.websiteProjectIds.includes(invoice.projectId)) return false;
      return context.seoWorkflowProjectIds.includes(invoice.projectId);
    });
  }
  const linked = property.projectId
    ? context.invoices.filter((invoice) => invoice.projectId === property.projectId)
    : [];
  if (context.deliveryPropertyCount <= 1) {
    return [...linked, ...context.invoices.filter((invoice) => !invoice.projectId)];
  }
  return linked;
}

export async function checkPropertyPayment(
  property: {
    id: string;
    orgId: string;
    projectId: string | null;
    fullPaymentConfirmed: boolean;
    serviceType?: string | null;
  },
  context?: PaymentContext
): Promise<PaymentCheck> {
  const paymentContext = context || (await loadPaymentContext(property.orgId));
  const seo = isSeoService(property.serviceType);
  const relevant = invoicesForProperty(property, paymentContext);
  const payments = property.projectId
    ? await prisma.projectPayment.findMany({
        where: { projectId: property.projectId },
        select: { status: true, label: true, amount: true },
      })
    : [];

  const billedPayments = payments.filter((item) => item.amount > 0);
  const unpaidPayments = billedPayments.filter((item) => item.status !== "paid");
  const unpaidInvoices = relevant.filter((invoice) => !invoicePaid(invoice));
  const invoiceRefs = relevant.filter((invoice) => invoicePaid(invoice)).map((invoice) => invoice.invoiceNumber);

  if (unpaidInvoices.length > 0 || unpaidPayments.length > 0) {
    return {
      paid: false,
      detail: "One or more project payments or invoices are still unpaid.",
      invoiceRefs,
    };
  }

  if (relevant.length > 0 || billedPayments.length > 0) {
    return {
      paid: true,
      detail: "Linked project payments and invoices are paid.",
      invoiceRefs,
    };
  }

  return {
    paid: property.fullPaymentConfirmed,
    detail: property.fullPaymentConfirmed
      ? "Full payment confirmed by VynTech."
      : seo
        ? "No issued invoices are linked yet."
        : "Full payment is not confirmed yet.",
    invoiceRefs,
  };
}

export function inventoryGaps(property: {
  serviceType?: string | null;
  platformType: string;
  productionUrl?: string | null;
  domainName: string | null;
  domainManagedBy: string;
  registrant: string | null;
  nameservers: string | null;
  dnsHost: string | null;
  hostingProvider: string | null;
  sslStatus: string | null;
  emailIncluded: boolean;
  emailProvider: string | null;
  backupSchedule: string | null;
  lastBackupStatus: string | null;
  licenses: string | null;
  handoverNotes: string | null;
}, ownerIssued: boolean, assetCount: number): string[] {
  const serviceType = property.serviceType || "web-development";
  const gaps: string[] = [];
  if (!ownerIssued) gaps.push("Customer owner login has not been issued.");
  if (!property.platformType) gaps.push("Platform type is missing.");
  if (serviceType === "mobile-app-development" && !property.productionUrl) {
    gaps.push("App Store or Play Store URL is not recorded.");
  }
  if (serviceUsesDomain(serviceType) && serviceType !== "seo-digital-marketing") {
    if (!property.domainName) gaps.push("Domain name is not recorded.");
    if (property.domainManagedBy !== "customer" && !property.registrant) {
      gaps.push("Domain registrant is not recorded.");
    }
    if (!property.nameservers && !property.dnsHost) gaps.push("DNS host or nameservers are not recorded.");
    if (!property.sslStatus) gaps.push("SSL status is not recorded.");
  }
  if (serviceUsesHosting(serviceType) && !property.hostingProvider) {
    gaps.push("Hosting provider is not recorded.");
  }
  if (serviceUsesEmail(serviceType) && property.emailIncluded && !property.emailProvider) {
    gaps.push("Email provider is not recorded.");
  }
  if (serviceUsesBackup(serviceType)) {
    if (!property.backupSchedule) gaps.push("Backup schedule is not recorded.");
    if (!isSuccessfulBackup(property.lastBackupStatus)) gaps.push("A successful backup is not recorded.");
  }
  if (serviceType === "seo-digital-marketing") {
    return gaps;
  }
  if (!property.licenses) gaps.push("Licenses and third-party accounts are not listed.");
  if (!property.handoverNotes) gaps.push("Handover package contents are not listed.");
  if (assetCount < 1 && !isHostedStorePlatform(property.platformType)) {
    gaps.push("No handover file has been uploaded.");
  }
  return gaps;
}

export function ownerLoginIssued(
  users: { role: string; status: string }[]
): boolean {
  return users.some((user) => user.role === "owner" && user.status === "active");
}

export function isSuccessfulBackup(status: string | null | undefined): boolean {
  const value = String(status || "").trim().toLowerCase();
  return value === "success" || value === "successful" || value === "ok";
}

export function assetAllowedByCapability(
  kind: string,
  property: { capSourceExport: boolean; capDatabaseExport: boolean; capMailboxExport: boolean }
): boolean {
  if (kind === "source") return property.capSourceExport;
  if (kind === "database") return property.capDatabaseExport;
  if (kind === "mailbox") return property.capMailboxExport;
  return true;
}
