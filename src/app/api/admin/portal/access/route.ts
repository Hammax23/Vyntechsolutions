import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { existingPortalAccountError, orgAccessClosed } from "@/lib/portal/accounts";
import { writePortalAudit } from "@/lib/portal/audit";
import { hashToken, newToken } from "@/lib/portal/crypto";
import { inviteUrl, sendPortalInviteEmail } from "@/lib/portal/mail";
import { isCustomerRole } from "@/lib/portal/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function ownerOnly(role: string, message: string) {
  if (role === "owner") return null;
  return NextResponse.json({ error: message }, { status: 403 });
}

async function sendInvite(user: { id: string; email: string; name: string; orgId: string }) {
  const token = newToken();
  await prisma.customerUser.update({
    where: { id: user.id },
    data: {
      status: "invited",
      inviteTokenHash: hashToken(token),
      inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      resetTokenHash: null,
      resetExpiresAt: null,
    },
  });
  let emailed = true;
  try {
    await sendPortalInviteEmail({ to: user.email, name: user.name, token });
  } catch {
    emailed = false;
  }
  return { emailed, inviteUrl: inviteUrl(token) };
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");

  try {
    if (action === "invite_user") {
      const orgId = String(body.orgId || "");
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const role = String(body.role || "viewer");
      if (!orgId || !name || !email.includes("@") || !isCustomerRole(role)) {
        return NextResponse.json({ error: "Enter a customer, name, email, and role." }, { status: 400 });
      }
      const org = await prisma.customerOrg.findUnique({
        where: { id: orgId },
        include: { users: { select: { role: true, status: true } } },
      });
      if (!org) return NextResponse.json({ error: "Customer not found." }, { status: 404 });
      if (orgAccessClosed(org.status)) {
        return NextResponse.json({ error: "Restore this customer account before inviting users." }, { status: 409 });
      }
      if (role === "owner") {
        const ownerPresent = org.users.some((user) => user.role === "owner" && user.status !== "disabled");
        if (ownerPresent) {
          return NextResponse.json({ error: "This customer already has an owner login. Invite another role, or disable the current owner first." }, { status: 409 });
        }
        if (auth.session.role !== "owner") {
          return NextResponse.json({ error: "Only the owner can invite a replacement account owner." }, { status: 403 });
        }
      }
      const existing = await prisma.customerUser.findUnique({
        where: { email },
        include: { org: { select: { name: true } } },
      });
      if (existing) {
        return NextResponse.json({ error: existingPortalAccountError(existing), field: "email" }, { status: 409 });
      }
      const token = newToken();
      const user = await prisma.customerUser.create({
        data: {
          orgId,
          name,
          email,
          role,
          status: "invited",
          inviteTokenHash: hashToken(token),
          inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      let emailed = true;
      try {
        await sendPortalInviteEmail({ to: email, name, token });
      } catch {
        emailed = false;
      }
      await writePortalAudit({
        orgId,
        actorType: "staff",
        actorId: auth.session.sub,
        action: "user_invited",
        meta: { userId: user.id, role, emailed },
      });
      return NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }, emailed, inviteUrl: inviteUrl(token) });
    }

    if (action === "cancel_invite" || action === "disable_user" || action === "restore_user") {
      const userId = String(body.userId || "");
      const user = await prisma.customerUser.findUnique({
        where: { id: userId },
        include: { org: { include: { users: { select: { id: true, role: true, status: true } } } } },
      });
      if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });

      if (action === "cancel_invite") {
        if (user.status !== "invited") {
          return NextResponse.json({ error: "Only a pending invitation can be cancelled." }, { status: 400 });
        }
        await writePortalAudit({
          orgId: user.orgId,
          actorType: "staff",
          actorId: auth.session.sub,
          action: "invite_cancelled",
          meta: { userId: user.id, email: user.email, role: user.role, name: user.name },
        });
        await prisma.customerUser.delete({ where: { id: user.id } });
        return NextResponse.json({ ok: true, emailReleased: user.email });
      }

      if (action === "disable_user") {
        if (user.status === "disabled") {
          return NextResponse.json({ error: "This login is already disabled." }, { status: 409 });
        }
        if (user.status === "invited") {
          return NextResponse.json({ error: "Cancel the pending invitation instead of disabling it." }, { status: 400 });
        }
        if (user.role === "owner") {
          const denied = ownerOnly(auth.session.role, "Only the owner can disable a customer owner login.");
          if (denied) return denied;
          const otherOwner = user.org.users.some((item) => item.id !== user.id && item.role === "owner" && item.status === "active");
          if (!otherOwner) {
            return NextResponse.json({ error: "This is the only active owner. Suspend the customer account instead of disabling the last owner login." }, { status: 409 });
          }
        }
        await prisma.customerUser.update({
          where: { id: user.id },
          data: {
            status: "disabled",
            inviteTokenHash: null,
            inviteExpiresAt: null,
            resetTokenHash: null,
            resetExpiresAt: null,
            mfaCodeHash: null,
            mfaExpiresAt: null,
          },
        });
        await writePortalAudit({
          orgId: user.orgId,
          actorType: "staff",
          actorId: auth.session.sub,
          action: "user_disabled",
          meta: { userId: user.id, email: user.email, role: user.role },
        });
        return NextResponse.json({ ok: true });
      }

      if (user.status !== "disabled") {
        return NextResponse.json({ error: "Only a disabled login can be restored." }, { status: 400 });
      }
      if (orgAccessClosed(user.org.status)) {
        return NextResponse.json({ error: "Restore the customer account before restoring this login." }, { status: 409 });
      }
      if (user.passwordHash) {
        await prisma.customerUser.update({
          where: { id: user.id },
          data: { status: "active", failedLogins: 0, lockedUntil: null },
        });
        await writePortalAudit({
          orgId: user.orgId,
          actorType: "staff",
          actorId: auth.session.sub,
          action: "user_restored",
          meta: { userId: user.id, email: user.email },
        });
        return NextResponse.json({ ok: true, restored: "active" });
      }
      const invite = await sendInvite(user);
      await writePortalAudit({
        orgId: user.orgId,
        actorType: "staff",
        actorId: auth.session.sub,
        action: "user_restored",
        meta: { userId: user.id, email: user.email, invited: true, emailed: invite.emailed },
      });
      return NextResponse.json({ ok: true, restored: "invited", ...invite });
    }

    if (action === "suspend_org" || action === "restore_org" || action === "archive_org") {
      const denied = ownerOnly(auth.session.role, "Only the owner can suspend, restore, or archive a customer account.");
      if (denied) return denied;
      const orgId = String(body.orgId || "");
      const org = await prisma.customerOrg.findUnique({ where: { id: orgId } });
      if (!org) return NextResponse.json({ error: "Customer not found." }, { status: 404 });

      if (action === "suspend_org") {
        if (org.status === "archived") {
          return NextResponse.json({ error: "An archived account cannot be suspended. Restore it first if access must return." }, { status: 409 });
        }
        if (org.status === "suspended") {
          return NextResponse.json({ error: "This customer account is already suspended." }, { status: 409 });
        }
        await prisma.customerOrg.update({ where: { id: org.id }, data: { status: "suspended" } });
        await writePortalAudit({
          orgId: org.id,
          actorType: "staff",
          actorId: auth.session.sub,
          action: "account_suspended",
        });
        return NextResponse.json({ ok: true, status: "suspended" });
      }

      if (action === "archive_org") {
        if (org.status === "archived") {
          return NextResponse.json({ error: "This customer account is already archived." }, { status: 409 });
        }
        await prisma.customerOrg.update({ where: { id: org.id }, data: { status: "archived" } });
        await writePortalAudit({
          orgId: org.id,
          actorType: "staff",
          actorId: auth.session.sub,
          action: "account_archived",
        });
        return NextResponse.json({ ok: true, status: "archived" });
      }

      if (org.status !== "suspended" && org.status !== "archived") {
        return NextResponse.json({ error: "Only a suspended or archived account can be restored." }, { status: 400 });
      }
      const nextStatus = (await prisma.customerUser.count({ where: { orgId: org.id, status: "active" } })) > 0 ? "active" : "invited";
      await prisma.customerOrg.update({ where: { id: org.id }, data: { status: nextStatus } });
      await writePortalAudit({
        orgId: org.id,
        actorType: "staff",
        actorId: auth.session.sub,
        action: "account_restored",
        meta: { status: nextStatus },
      });
      return NextResponse.json({ ok: true, status: nextStatus });
    }

    return NextResponse.json({ error: "Choose a valid access action." }, { status: 400 });
  } catch (error) {
    console.error("Admin portal access action failed", error);
    return NextResponse.json({ error: "The access change could not be saved. Please try again." }, { status: 500 });
  }
}
