import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

export async function writeSeoEvent(opts: {
  engagementId: string;
  itemType: string;
  itemId?: string | null;
  action: string;
  actorType: "staff" | "admin" | "customer" | "system";
  actorId?: string | null;
  meta?: Record<string, unknown> | null;
}): Promise<void> {
  await prisma.seoReportEvent.create({
    data: {
      engagementId: opts.engagementId,
      itemType: opts.itemType,
      itemId: opts.itemId || null,
      action: opts.action,
      actorType: opts.actorType,
      actorId: opts.actorId || null,
      meta: (opts.meta ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function writeSeoNotice(opts: {
  engagementId?: string | null;
  audience: "staff" | "admin";
  staffUserId?: string | null;
  title: string;
  body: string;
}): Promise<void> {
  await prisma.seoNotice.create({
    data: {
      engagementId: opts.engagementId || null,
      audience: opts.audience,
      staffUserId: opts.staffUserId || null,
      title: opts.title,
      body: opts.body,
    },
  });
}
