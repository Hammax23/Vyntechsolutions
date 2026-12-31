import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { existingPortalAccountError } from "@/lib/portal/accounts";
import { writePortalAudit } from "@/lib/portal/audit";
import { hashToken, newToken } from "@/lib/portal/crypto";
import { inviteUrl, sendPortalInviteEmail } from "@/lib/portal/mail";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;

  try {
    const [orgs, transfers, support, renewals, audit, managerProjects] = await Promise.all([
      prisma.customerOrg.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          users: { select: { id: true, name: true, email: true, role: true, status: true } },
          properties: {
            orderBy: { createdAt: "asc" },
            include: { seoEngagement: { select: { id: true, retainerStatus: true, targetMarket: true } } },
          },
        },
      }),
      prisma.customerTransferRequest.findMany({
        where: { status: { notIn: ["closed", "cancelled"] } },
        orderBy: { createdAt: "desc" },
        include: { property: { select: { name: true } }, org: { select: { name: true } } },
      }),
      prisma.customerSupportRequest.findMany({
        where: { status: { not: "closed" } },
        orderBy: { createdAt: "desc" },
        include: { org: { select: { name: true } } },
      }),
      prisma.customerProperty.findMany({
        where: {
          OR: [
            { hostingRenewalAt: { lte: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) } },
            { domainExpiry: { lte: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) } },
            { lastBackupStatus: "failed" },
          ],
        },
        select: {
          id: true,
          name: true,
          hostingRenewalAt: true,
          domainExpiry: true,
          lastBackupStatus: true,
          ownershipStatus: true,
          status: true,
        },
      }),
      prisma.customerAuditEvent.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          action: true,
          actorType: true,
          createdAt: true,
          org: { select: { name: true } },
        },
      }),
      prisma.project.findMany({
        where: { source: "project_manager" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          projectName: true,
          status: true,
          companyName: true,
          clientName: true,
          clientEmail: true,
          customerProperties: { select: { id: true, name: true } },
        },
      }),
    ]);

    const safeOrgs = orgs.map((org) => ({
      ...org,
      properties: org.properties.map(({ domainAuthCipher, ...property }) => ({
        ...property,
        hasDomainAuth: Boolean(domainAuthCipher),
      })),
    }));

    return NextResponse.json({
      orgs: safeOrgs,
      transfers,
      support,
      renewals,
      audit,
      managerProjects,
      role: auth.session.role,
    });
  } catch (error) {
    console.error("Admin portal load failed", error);
    return NextResponse.json({ error: "Client portal could not be loaded. Please try again." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  try {
    if (String(body.action || "") === "resend_invite") {
      const userId = String(body.userId || "");
      const user = await prisma.customerUser.findUnique({ where: { id: userId } });
      if (!user || user.status !== "invited") {
        return NextResponse.json({ error: "Only a pending invitation can be resent." }, { status: 400 });
      }
      const token = newToken();
      await prisma.customerUser.update({
        where: { id: user.id },
        data: {
          inviteTokenHash: hashToken(token),
          inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      let emailed = true;
      try {
        await sendPortalInviteEmail({ to: user.email, name: user.name, token });
      } catch {
        emailed = false;
      }
      await writePortalAudit({
        orgId: user.orgId,
        actorType: "staff",
        actorId: auth.session.sub,
        action: "invite_resent",
        meta: { userId: user.id, emailed },
      });
      return NextResponse.json({ emailed, inviteUrl: inviteUrl(token) });
    }
    const name = String(body.name || "").trim();
    const ownerName = String(body.ownerName || "").trim();
    const ownerEmail = String(body.ownerEmail || "").trim().toLowerCase();
    const billingEmail = String(body.billingEmail || ownerEmail).trim().toLowerCase();
    if (!name || !ownerName || !ownerEmail.includes("@")) {
      return NextResponse.json({ error: "Company name, owner name, and owner email are required." }, { status: 400 });
    }
    const existing = await prisma.customerUser.findUnique({
      where: { email: ownerEmail },
      include: { org: { select: { name: true } } },
    });
    if (existing) {
      return NextResponse.json(
        {
          error: existingPortalAccountError(existing),
          field: "ownerEmail",
        },
        { status: 409 }
      );
    }

    const token = newToken();
    const org = await prisma.customerOrg.create({
      data: {
        name,
        billingEmail,
        billingPhone: String(body.billingPhone || "").trim() || null,
        status: "invited",
        users: {
          create: {
            name: ownerName,
            email: ownerEmail,
            role: "owner",
            status: "invited",
            inviteTokenHash: hashToken(token),
            inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
        },
      },
      include: { users: true },
    });

    let emailed = true;
    try {
      await sendPortalInviteEmail({ to: ownerEmail, name: ownerName, token });
    } catch {
      emailed = false;
    }
    await writePortalAudit({
      orgId: org.id,
      actorType: "staff",
      actorId: auth.session.sub,
      action: "customer_invited",
      meta: { emailed },
    });
    return NextResponse.json({
      org: {
        id: org.id,
        name: org.name,
        billingEmail: org.billingEmail,
        status: org.status,
      },
      emailed,
      inviteUrl: inviteUrl(token),
    });
  } catch (error) {
    console.error("Admin portal invite failed", error);
    return NextResponse.json({ error: "Customer could not be created. Please try again." }, { status: 500 });
  }
}
