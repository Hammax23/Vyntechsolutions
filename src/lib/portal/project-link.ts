import prisma from "@/lib/prisma";
import { COMPANY_PHONE_E164 } from "@/lib/company";
import { seedNewProjectWorkflow, ensureProjectWorkflow } from "@/lib/admin/seed-project-workflow";
import { CREATE_MANAGER_PROJECT, isSeoService, serviceLabel } from "@/lib/portal/format";

export { CREATE_MANAGER_PROJECT };

function normalizeEmail(value: string | null | undefined): string {
  return String(value || "").trim().toLowerCase();
}

export function managerProjectStatusForProperty(_status?: string | null): string {
  return "discovery";
}

async function orgEmails(orgId: string): Promise<string[]> {
  const org = await prisma.customerOrg.findUnique({
    where: { id: orgId },
    include: { users: { select: { email: true } } },
  });
  if (!org) return [];
  return Array.from(
    new Set([org.billingEmail, ...org.users.map((user) => user.email)].map(normalizeEmail).filter(Boolean))
  );
}

export async function createManagerProjectForProperty(propertyId: string): Promise<string> {
  const property = await prisma.customerProperty.findUnique({
    where: { id: propertyId },
    include: {
      org: {
        include: { users: { where: { role: "owner" }, take: 1, select: { name: true, email: true } } },
      },
    },
  });
  if (!property) throw new Error("Project not found.");
  if (isSeoService(property.serviceType)) {
    throw new Error("SEO services do not use a Project Manager delivery stage.");
  }
  if (property.projectId) {
    await ensureProjectWorkflow(property.projectId);
    return property.projectId;
  }

  const owner = property.org.users[0];
  const project = await prisma.project.create({
    data: {
      projectName: property.name,
      description: `${serviceLabel(property.serviceType)} delivery for ${property.org.name}.`,
      clientName: owner?.name || property.org.name,
      clientEmail: property.org.billingEmail || owner?.email || "",
      clientPhone: property.org.billingPhone || COMPANY_PHONE_E164,
      companyName: property.org.name,
      services: [serviceLabel(property.serviceType)],
      status: managerProjectStatusForProperty(property.status),
      source: "project_manager",
      activityLogs: {
        create: {
          action: "Project created from Client Portal service record",
          user: "System",
        },
      },
    },
  });
  try {
    await seedNewProjectWorkflow(project.id, 0);
    await prisma.customerProperty.update({
      where: { id: property.id },
      data: { projectId: project.id },
    });
  } catch (error) {
    await prisma.project.delete({ where: { id: project.id } }).catch(() => null);
    throw error;
  }
  return project.id;
}

export async function resolveManagerProjectId(
  raw: unknown,
  currentPropertyId?: string,
  orgId?: string
): Promise<{ projectId: string | null } | { error: string }> {
  const projectId = String(raw || "").trim();
  if (!projectId || projectId === CREATE_MANAGER_PROJECT) return { projectId: null };

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, source: true, clientEmail: true, companyName: true },
  });
  if (!project || project.source !== "project_manager") {
    return { error: "Select a Project Manager project." };
  }

  if (orgId) {
    const emails = await orgEmails(orgId);
    const projectEmail = normalizeEmail(project.clientEmail);
    if (!projectEmail || !emails.includes(projectEmail)) {
      return { error: "That Project Manager project belongs to a different client email." };
    }
  }

  const linked = await prisma.customerProperty.findFirst({
    where: {
      projectId,
      ...(currentPropertyId ? { id: { not: currentPropertyId } } : {}),
    },
    select: { id: true, name: true },
  });
  if (linked) {
    return { error: `That Project Manager project is already linked to ${linked.name}.` };
  }

  return { projectId };
}

export async function assignManagerProject(opts: {
  propertyId: string;
  orgId: string;
  serviceType: string;
  rawProjectId: unknown;
}): Promise<{ projectId: string | null } | { error: string }> {
  if (isSeoService(opts.serviceType)) return { projectId: null };
  const raw = String(opts.rawProjectId || "").trim();
  if (!raw || raw === CREATE_MANAGER_PROJECT) {
    return { projectId: await createManagerProjectForProperty(opts.propertyId) };
  }
  const linked = await resolveManagerProjectId(raw, opts.propertyId, opts.orgId);
  if ("error" in linked) return linked;
  if (linked.projectId) await ensureProjectWorkflow(linked.projectId);
  return linked;
}
