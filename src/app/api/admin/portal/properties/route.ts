import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { writePortalAudit } from "@/lib/portal/audit";
import {
  defaultCapabilities,
  defaultPlatformForService,
  isPlatformForService,
  isPortalService,
  serviceUsesEmail,
  serviceUsesHosting,
} from "@/lib/portal/format";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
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
  const caps = defaultCapabilities(platformType, serviceType);
  const property = await prisma.customerProperty.create({
    data: {
      orgId,
      name,
      serviceType,
      platformType,
      projectId: String(body.projectId || "").trim() || null,
      productionUrl: String(body.productionUrl || "").trim() || null,
      status: "in_delivery",
      emailIncluded: serviceUsesEmail(serviceType),
      managedEmail: serviceUsesEmail(serviceType),
      managedHosting: serviceUsesHosting(serviceType),
      ...caps,
    },
  });
  await writePortalAudit({
    orgId,
    propertyId: property.id,
    actorType: "staff",
    actorId: auth.session.sub,
    action: "property_created",
  });
  const { domainAuthCipher: _hidden, ...safe } = property;
  return NextResponse.json({ property: safe });
}
