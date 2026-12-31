import { calculateBillingTotals, type BillingLineItem } from "@/lib/admin/billing-invoice-types";
import { deriveBillingStatus } from "@/lib/admin/billing-invoice-status";
import { ensureProjectWorkflow } from "@/lib/admin/seed-project-workflow";
import prisma from "@/lib/prisma";
import { loadPortalInvoices } from "@/lib/portal/data";
import { isSeoService, serviceUsesDomain, serviceUsesEmail, serviceUsesHosting } from "@/lib/portal/format";
import { checkPropertyPayment, loadPaymentContext } from "@/lib/portal/ownership";
import { deliveryStage, type PortalStage } from "@/lib/portal/stage";

export type PortalInvoiceView = {
  id: string;
  invoiceNumber: string;
  status: string;
  issueDate: Date;
  dueDate: Date | null;
  paidAt: Date | null;
  checkoutUrl: string | null;
  projectId: string | null;
  projectTitle: string | null;
  total: number;
  amountPaid: number;
  balance: number;
  paymentMethod: string | null;
};

export type PortalMilestoneView = {
  id: string;
  projectId: string;
  projectName: string;
  label: string;
  percent: number;
  amount: number;
  status: string;
  dueDate: Date | null;
  paidAt: Date | null;
};

export type PortalProjectCard = {
  id: string;
  name: string;
  serviceType: string;
  productionUrl: string | null;
  ownershipStatus: string;
  propertyStatus: string;
  stage: PortalStage;
  paymentDetail: string;
  paymentPaid: boolean;
  nextRenewalAt: Date | null;
  hostingRenewalAt: Date | null;
  domainExpiry: Date | null;
  emailRenewalAt: Date | null;
  emailIncluded: boolean;
  managedMaintenance: boolean;
  projectId: string | null;
  startDate: Date | null;
  deadline: Date | null;
  budget: number;
  createdAt: Date;
};

export type PortalDashboard = {
  projects: PortalProjectCard[];
  invoices: PortalInvoiceView[];
  milestones: PortalMilestoneView[];
  hasLinkedDelivery: boolean;
  paidCount: number;
  unpaidCount: number;
  overdueCount: number;
  outstandingBalance: number;
  nextInvoiceDueAt: Date | null;
  nextRenewalAt: Date | null;
};

function invoiceView(invoice: {
  id: string;
  invoiceNumber: string;
  status: string;
  issueDate: Date;
  dueDate: Date | null;
  paidAt: Date | null;
  checkoutUrl: string | null;
  projectId: string | null;
  projectTitle: string | null;
  lineItems: unknown;
  discountPercent: number;
  hstPercent: number;
  amountPaid: number;
  paymentMethod?: string | null;
}): PortalInvoiceView {
  const totals = calculateBillingTotals({
    lineItems: (invoice.lineItems as BillingLineItem[]) || [],
    discountPercent: invoice.discountPercent,
    hstPercent: invoice.hstPercent,
    amountPaid: invoice.amountPaid,
  });
  const status = deriveBillingStatus({
    status: invoice.status,
    dueDate: invoice.dueDate,
    amountPaid: invoice.amountPaid,
    lineItems: invoice.lineItems,
    discountPercent: invoice.discountPercent,
    hstPercent: invoice.hstPercent,
  });
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    paidAt: invoice.paidAt,
    checkoutUrl: invoice.checkoutUrl,
    projectId: invoice.projectId,
    projectTitle: invoice.projectTitle,
    total: totals.total,
    amountPaid: invoice.amountPaid,
    balance: totals.balance,
    paymentMethod: invoice.paymentMethod || null,
  };
}

function earliestDate(values: Array<Date | null | undefined>): Date | null {
  const dates = values.filter((value): value is Date => Boolean(value));
  if (dates.length === 0) return null;
  return dates.reduce((soonest, value) => (value.getTime() < soonest.getTime() ? value : soonest));
}

export function propertyRenewalDate(property: {
  serviceType: string;
  hostingRenewalAt: Date | null;
  domainExpiry: Date | null;
  emailRenewalAt: Date | null;
  emailIncluded: boolean;
}): Date | null {
  if (isSeoService(property.serviceType)) return null;
  return earliestDate([
    serviceUsesHosting(property.serviceType) ? property.hostingRenewalAt : null,
    serviceUsesDomain(property.serviceType) ? property.domainExpiry : null,
    serviceUsesEmail(property.serviceType) && property.emailIncluded ? property.emailRenewalAt : null,
  ]);
}

export async function loadPortalDashboard(orgId: string): Promise<PortalDashboard> {
  const properties = await prisma.customerProperty.findMany({
    where: { orgId },
    orderBy: { createdAt: "asc" },
    include: { seoEngagement: { select: { retainerStatus: true } } },
  });
  const projectIds = properties.map((item) => item.projectId).filter((id): id is string => Boolean(id));
  if (projectIds.length) {
    await Promise.all(projectIds.map((id) => ensureProjectWorkflow(id)));
  }
  const [projects, invoices, payments, paymentContext] = await Promise.all([
    projectIds.length
      ? prisma.project.findMany({
          where: { id: { in: projectIds }, source: "project_manager" },
          select: { id: true, projectName: true, status: true, progress: true, startDate: true, deadline: true, budget: true, createdAt: true },
        })
      : Promise.resolve([]),
    loadPortalInvoices(orgId),
    projectIds.length
      ? prisma.projectPayment.findMany({
          where: { projectId: { in: projectIds } },
          orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }],
        })
      : Promise.resolve([]),
    loadPaymentContext(orgId),
  ]);

  const projectById = new Map(projects.map((item) => [item.id, item]));
  const invoiceViews = invoices.map(invoiceView);
  const unpaidInvoices = invoiceViews.filter((item) => item.status !== "paid");
  const cards: PortalProjectCard[] = [];

  for (const property of properties) {
    const payment = await checkPropertyPayment(property, paymentContext);
    const linked = property.projectId ? projectById.get(property.projectId) || null : null;
    cards.push({
      id: property.id,
      name: property.name,
      serviceType: property.serviceType,
      productionUrl: property.productionUrl,
      ownershipStatus: property.ownershipStatus,
      propertyStatus: property.status,
      stage: deliveryStage({
        serviceType: property.serviceType,
        propertyStatus: property.status,
        retainerStatus: property.seoEngagement?.retainerStatus,
        project: linked,
      }),
      paymentDetail: payment.detail,
      paymentPaid: payment.paid,
      nextRenewalAt: propertyRenewalDate(property),
      hostingRenewalAt: isSeoService(property.serviceType) ? null : property.hostingRenewalAt,
      domainExpiry: isSeoService(property.serviceType) ? null : property.domainExpiry,
      emailRenewalAt: isSeoService(property.serviceType) ? null : property.emailRenewalAt,
      emailIncluded: property.emailIncluded,
      managedMaintenance: property.managedMaintenance,
      projectId: property.projectId,
      startDate: linked && "startDate" in linked ? linked.startDate : property.createdAt,
      deadline: linked && "deadline" in linked ? linked.deadline : null,
      budget: linked && "budget" in linked ? linked.budget : 0,
      createdAt: property.createdAt,
    });
  }

  return {
    projects: cards,
    invoices: invoiceViews,
    milestones: payments.map((item) => ({
      id: item.id,
      projectId: item.projectId,
      projectName: projectById.get(item.projectId)?.projectName || "Project",
      label: item.label,
      percent: item.percent,
      amount: item.amount,
      status: item.status,
      dueDate: item.dueDate,
      paidAt: item.paidAt,
    })),
    hasLinkedDelivery: projectIds.length > 0,
    paidCount: invoiceViews.filter((item) => item.status === "paid").length,
    unpaidCount: unpaidInvoices.length,
    overdueCount: invoiceViews.filter((item) => item.status === "overdue").length,
    outstandingBalance: unpaidInvoices.reduce((total, item) => total + item.balance, 0),
    nextInvoiceDueAt: earliestDate(unpaidInvoices.map((item) => item.dueDate)),
    nextRenewalAt: earliestDate(cards.map((item) => item.nextRenewalAt)),
  };
}
