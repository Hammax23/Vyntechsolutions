import prisma from "@/lib/prisma";
import {
  isHostedStorePlatform,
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

export async function checkPropertyPayment(property: {
  id: string;
  projectId: string | null;
  fullPaymentConfirmed: boolean;
}): Promise<PaymentCheck> {
  if (!property.projectId) {
    return {
      paid: property.fullPaymentConfirmed,
      detail: property.fullPaymentConfirmed
        ? "Full payment confirmed by VynTech."
        : "Full payment is not confirmed yet.",
      invoiceRefs: [],
    };
  }

  const [payments, invoices] = await Promise.all([
    prisma.projectPayment.findMany({
      where: { projectId: property.projectId },
      select: { status: true, label: true },
    }),
    prisma.billingInvoice.findMany({
      where: {
        projectId: property.projectId,
        deletedAt: null,
        status: { not: "cancelled" },
      },
      select: { invoiceNumber: true, status: true },
    }),
  ]);

  const unpaidPayments = payments.filter((item) => item.status !== "paid");
  const unpaidInvoices = invoices.filter((item) => item.status !== "paid");
  const invoiceRefs = invoices.filter((item) => item.status === "paid").map((item) => item.invoiceNumber);

  if (payments.length === 0 && invoices.length === 0) {
    return {
      paid: property.fullPaymentConfirmed,
      detail: property.fullPaymentConfirmed
        ? "Full payment confirmed by VynTech."
        : "No paid project invoices are linked yet.",
      invoiceRefs,
    };
  }

  if (unpaidPayments.length > 0 || unpaidInvoices.length > 0) {
    return {
      paid: false,
      detail: "One or more project payments or invoices are still unpaid.",
      invoiceRefs,
    };
  }

  return {
    paid: true,
    detail: "Linked project payments and invoices are paid.",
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
  if (serviceUsesDomain(serviceType)) {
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
