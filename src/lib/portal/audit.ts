import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

export async function writePortalAudit(opts: {
  orgId?: string | null;
  propertyId?: string | null;
  actorType: "customer" | "staff" | "system";
  actorId?: string | null;
  action: string;
  meta?: Record<string, unknown>;
}) {
  await prisma.customerAuditEvent.create({
    data: {
      orgId: opts.orgId || null,
      propertyId: opts.propertyId || null,
      actorType: opts.actorType,
      actorId: opts.actorId || null,
      action: opts.action,
      meta: opts.meta ? (opts.meta as Prisma.InputJsonValue) : undefined,
    },
  });
}
