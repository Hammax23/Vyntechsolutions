import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { writePortalAudit } from "@/lib/portal/audit";
import { encryptSecret } from "@/lib/portal/crypto";
import { checkPropertyPayment, inventoryGaps, ownerLoginIssued } from "@/lib/portal/ownership";
import { isPlatformForService, isPortalService, isSeoService } from "@/lib/portal/format";
import { CREATE_MANAGER_PROJECT, assignManagerProject, resolveManagerProjectId } from "@/lib/portal/project-link";
import { ensureSeoEngagementForProperty } from "@/lib/seo/engagement";
import { notifyPortalUsers } from "@/lib/portal/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TEXT_FIELDS = [
  "name",
  "serviceType",
  "platformType",
  "productionUrl",
  "stagingUrl",
  "domainName",
  "registrar",
  "nameservers",
  "registrant",
  "dnsHost",
  "domainManagedBy",
  "hostingProvider",
  "hostingPlan",
  "sslStatus",
  "environmentNotes",
  "emailProvider",
  "mailboxes",
  "emailDnsStatus",
  "sourceLocation",
  "databaseType",
  "fileStorageLocation",
  "backupSchedule",
  "backupRetention",
  "lastBackupStatus",
  "backupLocation",
  "licenses",
  "handoverNotes",
] as const;

const BOOL_FIELDS = [
  "emailIncluded",
  "capSourceExport",
  "capDatabaseExport",
  "capMailboxExport",
  "capDomainTransfer",
  "capPlatformOwnerTransfer",
  "managedHosting",
  "managedEmail",
  "managedRenewals",
  "managedMaintenance",
  "serviceSuspended",
  "handoverReady",
  "fullPaymentConfirmed",
  "transferFrozen",
] as const;

const DATE_FIELDS = [
  "domainExpiry",
  "domainLockUntil",
  "hostingRenewalAt",
  "sslExpiry",
  "emailRenewalAt",
  "lastBackupAt",
  "lastRestoreTestAt",
] as const;

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const property = await prisma.customerProperty.findUnique({
    where: { id: params.id },
    include: {
      assets: { orderBy: { createdAt: "desc" } },
      org: { include: { users: true } },
      seoEngagement: { select: { id: true, retainerStatus: true, targetMarket: true } },
    },
  });
  if (!property) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const payment = await checkPropertyPayment(property);
  const ownerIssued = ownerLoginIssued(property.org.users);
  const gaps = inventoryGaps(property, ownerIssued, property.assets.length);
  const { domainAuthCipher: _hidden, ...safe } = property;
  return NextResponse.json({
    property: {
      ...safe,
      org: {
        ...safe.org,
        users: safe.org.users.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
        })),
      },
    },
    payment,
    gaps,
    role: auth.session.role,
    hasDomainAuth: Boolean(property.domainAuthCipher),
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const property = await prisma.customerProperty.findUnique({
    where: { id: params.id },
    include: { org: { include: { users: true } }, assets: true },
  });
  if (!property) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const data: Record<string, unknown> = {};

  for (const field of TEXT_FIELDS) {
    if (field in body) data[field] = String(body[field] || "").trim() || null;
  }
  if ("serviceType" in body) {
    const serviceType = String(body.serviceType || "").trim();
    if (!isPortalService(serviceType)) {
      return NextResponse.json({ error: "Select a supported service." }, { status: 400 });
    }
    data.serviceType = serviceType;
  }
  const nextServiceType = String(data.serviceType || property.serviceType || "web-development");
  if ("projectId" in body || isSeoService(nextServiceType)) {
    if (isSeoService(nextServiceType)) {
      data.projectId = null;
    } else {
      const requested = String(body.projectId || "").trim();
      if (!requested) {
        data.projectId = null;
      } else if (requested === CREATE_MANAGER_PROJECT) {
        data.projectId = property.projectId;
      } else {
        const linkedProject = await resolveManagerProjectId(requested, property.id, property.orgId);
        if ("error" in linkedProject) {
          return NextResponse.json({ error: linkedProject.error }, { status: 400 });
        }
        data.projectId = linkedProject.projectId;
      }
    }
  }
  if ("platformType" in body) {
    const platformType = String(body.platformType || "").trim();
    const serviceType = String(data.serviceType || property.serviceType || "web-development");
    const unchanged = serviceType === (property.serviceType || "web-development") && platformType === property.platformType;
    if (!unchanged && !isPlatformForService(serviceType, platformType)) {
      return NextResponse.json({ error: "Select a platform that matches this service." }, { status: 400 });
    }
    data.platformType = platformType;
  }
  for (const field of BOOL_FIELDS) {
    if (field in body) {
      if (
        auth.session.role !== "owner" &&
        (field === "fullPaymentConfirmed" || field === "transferFrozen")
      ) {
        return NextResponse.json({ error: "Only the owner can change this setting." }, { status: 403 });
      }
      data[field] = Boolean(body[field]);
    }
  }
  for (const field of DATE_FIELDS) {
    if (field in body) {
      const raw = String(body[field] || "").trim();
      data[field] = raw ? new Date(`${raw}T12:00:00.000Z`) : null;
    }
  }
  if (typeof body.domainAuthCode === "string" && body.domainAuthCode.trim()) {
    if (auth.session.role !== "owner") {
      return NextResponse.json({ error: "Only the owner can store domain authorization." }, { status: 403 });
    }
    data.domainAuthCipher = encryptSecret(body.domainAuthCode.trim());
  }

  const wasSuspended = property.serviceSuspended;
  let updated = await prisma.customerProperty.update({
    where: { id: property.id },
    data,
    include: { org: { include: { users: true } }, assets: true },
  });
  if (!wasSuspended && updated.serviceSuspended) {
    await notifyPortalUsers({
      orgId: updated.orgId,
      pref: "siteDown",
      subject: `${updated.name} is marked suspended`,
      detail: `${updated.name} was recorded as suspended. Open the client portal or contact VynTech if you need it restored.`,
      href: "/portal",
    });
  }
  if (!isSeoService(updated.serviceType) && String(body.projectId || "").trim() === CREATE_MANAGER_PROJECT) {
    const assigned = await assignManagerProject({
      propertyId: updated.id,
      orgId: updated.orgId,
      serviceType: updated.serviceType,
      rawProjectId: CREATE_MANAGER_PROJECT,
    });
    if ("error" in assigned) {
      return NextResponse.json({ error: assigned.error }, { status: 400 });
    }
    updated = await prisma.customerProperty.findUniqueOrThrow({
      where: { id: updated.id },
      include: { org: { include: { users: true } }, assets: true },
    });
  } else if (updated.projectId) {
    await assignManagerProject({
      propertyId: updated.id,
      orgId: updated.orgId,
      serviceType: updated.serviceType,
      rawProjectId: updated.projectId,
    });
  }
  if (isSeoService(updated.serviceType)) {
    try {
      await ensureSeoEngagementForProperty(updated.id, auth.session.sub);
    } catch (error) {
      console.error("SEO engagement auto-create failed", error);
    }
  }
  const payment = await checkPropertyPayment(updated);
  const gaps = inventoryGaps(
    updated,
    ownerLoginIssued(updated.org.users),
    updated.assets.length
  );
  const inventoryComplete = gaps.length === 0;
  const status =
    updated.ownershipStatus === "owned"
      ? updated.serviceSuspended
        ? "suspended_service"
        : updated.status === "suspended_service"
          ? "owned_managed"
          : updated.status
      : payment.paid
        ? "paid_pending_handover"
        : updated.status === "onboarding"
          ? "in_delivery"
          : updated.status;

  const saved = await prisma.customerProperty.update({
    where: { id: updated.id },
    data: { inventoryComplete, status },
  });
  await writePortalAudit({
    orgId: property.orgId,
    propertyId: property.id,
    actorType: "staff",
    actorId: auth.session.sub,
    action: "property_updated",
  });
  const { domainAuthCipher: _hidden, ...safe } = saved;
  return NextResponse.json({ property: safe, payment, gaps });
}
