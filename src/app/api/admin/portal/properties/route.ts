import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { orgAccessClosed } from "@/lib/portal/accounts";
import { writePortalAudit } from "@/lib/portal/audit";
import {
  defaultCapabilities,
  defaultPlatformForService,
  isPlatformForService,
  isPortalService,
  isSeoService,
  serviceUsesEmail,
  serviceUsesHosting,
} from "@/lib/portal/format";
import { CREATE_MANAGER_PROJECT, assignManagerProject, resolveManagerProjectId } from "@/lib/portal/project-link";
import { ensureSeoEngagementForProperty } from "@/lib/seo/engagement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  try {
  const orgId = String(body.orgId || "");
  const name = String(body.name || "").trim();
  const serviceType = String(body.serviceType || "web-development");
  const platformType = String(body.platformType || defaultPlatformForService(serviceType));
  if (!orgId || !name) {
    return NextResponse.json({ error: "Customer and project name are required." }, { status: 400 });
  }
  if (!isPortalService(serviceType)) {
    return NextResponse.json({ error: "Select a supported service." }, { status: 400 });
  }
  if (!isPlatformForService(serviceType, platformType)) {
    return NextResponse.json({ error: "Select a platform that matches this service." }, { status: 400 });
  }
  const org = await prisma.customerOrg.findUnique({ where: { id: orgId } });
  if (!org) return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  if (orgAccessClosed(org.status)) {
    return NextResponse.json({ error: "Restore this customer account before attaching a service." }, { status: 409 });
  }
  const requestedProjectId = String(body.projectId || "").trim();
  const createManagerProject = !isSeoService(serviceType) && (!requestedProjectId || requestedProjectId === CREATE_MANAGER_PROJECT);
  const linkedProject = createManagerProject || isSeoService(serviceType)
    ? { projectId: null }
    : await resolveManagerProjectId(requestedProjectId, undefined, orgId);
  if ("error" in linkedProject) {
    return NextResponse.json({ error: linkedProject.error }, { status: 400 });
  }
  const caps = defaultCapabilities(platformType, serviceType);
  const property = await prisma.customerProperty.create({
    data: {
      orgId,
      name,
      serviceType,
      platformType,
      projectId: linkedProject.projectId,
      productionUrl: String(body.productionUrl || "").trim() || null,
      status: "in_delivery",
      emailIncluded: serviceUsesEmail(serviceType),
      managedEmail: serviceUsesEmail(serviceType),
      managedHosting: serviceUsesHosting(serviceType),
      ...caps,
    },
  });
  let saved = property;
  try {
    if (createManagerProject) {
      const assigned = await assignManagerProject({
        propertyId: property.id,
        orgId,
        serviceType,
        rawProjectId: CREATE_MANAGER_PROJECT,
      });
      if ("error" in assigned) {
        await prisma.customerProperty.delete({ where: { id: property.id } });
        return NextResponse.json({ error: assigned.error }, { status: 400 });
      }
      saved = await prisma.customerProperty.findUniqueOrThrow({ where: { id: property.id } });
    } else if (linkedProject.projectId) {
      const assigned = await assignManagerProject({
        propertyId: property.id,
        orgId,
        serviceType,
        rawProjectId: linkedProject.projectId,
      });
      if ("error" in assigned) {
        await prisma.customerProperty.delete({ where: { id: property.id } });
        return NextResponse.json({ error: assigned.error }, { status: 400 });
      }
      saved = await prisma.customerProperty.findUniqueOrThrow({ where: { id: property.id } });
    }
    if (isSeoService(serviceType)) {
      try {
        await ensureSeoEngagementForProperty(saved.id, auth.session.sub);
      } catch (error) {
        console.error("SEO engagement auto-create failed", error);
      }
    }
  } catch (error) {
    await prisma.customerProperty.delete({ where: { id: property.id } }).catch(() => null);
    throw error;
  }
  await writePortalAudit({
    orgId,
    propertyId: saved.id,
    actorType: "staff",
    actorId: auth.session.sub,
    action: "property_created",
  });
  const { domainAuthCipher: _hidden, ...safe } = saved;
  return NextResponse.json({ property: safe });
  } catch (error) {
    console.error("Admin portal project create failed", error);
    return NextResponse.json({ error: "Project could not be created. Please try again." }, { status: 500 });
  }
}
