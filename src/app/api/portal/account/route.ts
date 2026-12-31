import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import prisma from "@/lib/prisma";
import { canManageUsers } from "@/lib/portal/acl";
import { existingPortalAccountError } from "@/lib/portal/accounts";
import { writePortalAudit } from "@/lib/portal/audit";
import { decryptSecret, encryptSecret, hashToken, newToken } from "@/lib/portal/crypto";
import { inviteUrl, sendPortalInviteEmail } from "@/lib/portal/mail";
import { parseEmailPrefs } from "@/lib/portal/prefs";
import { requirePortalApi } from "@/lib/portal/require";
import { isCustomerRole } from "@/lib/portal/session";
import { newBackupCodes, newTotpSecret, totpUri, verifyTotp } from "@/lib/portal/totp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "save_prefs") {
    const current = await prisma.customerUser.findUnique({ where: { id: auth.session.sub }, select: { emailPrefs: true, appearance: true } });
    const prefs = body.prefs ? parseEmailPrefs(body.prefs) : parseEmailPrefs(current?.emailPrefs);
    const currentRaw = current?.emailPrefs && typeof current.emailPrefs === "object" ? (current.emailPrefs as Record<string, unknown>) : {};
    const appearance = body.appearance === "dark" || body.appearance === "light" ? body.appearance : current?.appearance === "dark" ? "dark" : "light";
    await prisma.customerUser.update({
      where: { id: auth.session.sub },
      data: { emailPrefs: { ...prefs, ...(typeof currentRaw.lastWeeklySentAt === "string" ? { lastWeeklySentAt: currentRaw.lastWeeklySentAt } : {}) }, appearance },
    });
    return NextResponse.json({ ok: true, prefs, appearance });
  }

  if (action === "save_company") {
    if (!canManageUsers(auth.session.role)) {
      return NextResponse.json({ error: "Only the account owner can update company details." }, { status: 403 });
    }
    const name = String(body.name || "").trim();
    const billingEmail = String(body.billingEmail || "").trim().toLowerCase();
    const billingPhone = String(body.billingPhone || "").trim();
    const billingAddress = String(body.billingAddress || "").trim();
    if (!name || !billingEmail.includes("@")) {
      return NextResponse.json({ error: "Enter a company name and invoice email." }, { status: 400 });
    }
    await prisma.customerOrg.update({
      where: { id: auth.session.orgId },
      data: { name, billingEmail, billingPhone: billingPhone || null, billingAddress: billingAddress || null },
    });
    await writePortalAudit({
      orgId: auth.session.orgId,
      actorType: "customer",
      actorId: auth.session.sub,
      action: "company_updated",
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "change_password") {
    const current = String(body.current || "");
    const next = String(body.next || "");
    if (next.length < 10) return NextResponse.json({ error: "Password must be at least 10 characters." }, { status: 400 });
    const user = await prisma.customerUser.findUnique({ where: { id: auth.session.sub } });
    if (!user?.passwordHash || !(await bcrypt.compare(current, user.passwordHash))) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
    }
    await prisma.customerUser.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(next, 12), passwordChangedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "start_totp") {
    const secret = newTotpSecret();
    await prisma.customerUser.update({
      where: { id: auth.session.sub },
      data: { totpSecretCipher: encryptSecret(secret), totpEnabled: false },
    });
    const qr = await QRCode.toDataURL(totpUri(secret, auth.session.email));
    return NextResponse.json({ secret, qr });
  }

  if (action === "enable_totp") {
    const user = await prisma.customerUser.findUnique({ where: { id: auth.session.sub } });
    const secret = decryptSecret(user?.totpSecretCipher);
    if (!secret || !verifyTotp(secret, String(body.code || ""))) {
      return NextResponse.json({ error: "That authenticator code is incorrect." }, { status: 400 });
    }
    const backups = newBackupCodes();
    await prisma.customerUser.update({
      where: { id: auth.session.sub },
      data: {
        totpEnabled: true,
        twoStepEmail: false,
        totpBackupHashes: backups.map((code) => hashToken(code)),
      },
    });
    return NextResponse.json({ ok: true, backups });
  }

  if (action === "disable_totp") {
    const user = await prisma.customerUser.findUnique({ where: { id: auth.session.sub }, include: { org: true } });
    if (user?.org.requireTwoStep && auth.session.role !== "owner") {
      return NextResponse.json({ error: "Two-step sign-in is required for this account." }, { status: 400 });
    }
    await prisma.customerUser.update({
      where: { id: auth.session.sub },
      data: { totpEnabled: false, totpSecretCipher: null, totpBackupHashes: [], twoStepEmail: false },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "enable_email_two_step") {
    await prisma.customerUser.update({
      where: { id: auth.session.sub },
      data: { twoStepEmail: true },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "require_two_step") {
    if (!canManageUsers(auth.session.role)) {
      return NextResponse.json({ error: "Only the account owner can require two-step sign-in." }, { status: 403 });
    }
    await prisma.customerOrg.update({
      where: { id: auth.session.orgId },
      data: { requireTwoStep: Boolean(body.enabled) },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "edit_user") {
    if (!canManageUsers(auth.session.role)) {
      return NextResponse.json({ error: "Only the account owner can edit users." }, { status: 403 });
    }
    const userId = String(body.userId || "");
    const name = String(body.name || "").trim();
    const role = String(body.role || "");
    const target = await prisma.customerUser.findFirst({ where: { id: userId, orgId: auth.session.orgId } });
    if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
    if (target.role === "owner") return NextResponse.json({ error: "The account owner cannot be edited here." }, { status: 400 });
    if (!name || !isCustomerRole(role) || role === "owner") {
      return NextResponse.json({ error: "Enter a name and a role other than owner." }, { status: 400 });
    }
    await prisma.customerUser.update({ where: { id: target.id }, data: { name, role } });
    return NextResponse.json({ ok: true });
  }

  if (action === "disable_user") {
    if (!canManageUsers(auth.session.role)) {
      return NextResponse.json({ error: "Only the account owner can invite users." }, { status: 403 });
    }
    const userId = String(body.userId || "");
    const target = await prisma.customerUser.findFirst({
      where: { id: userId, orgId: auth.session.orgId },
    });
    if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
    if (target.id === auth.session.sub) {
      return NextResponse.json({ error: "You cannot remove your own owner login." }, { status: 400 });
    }
    if (target.role === "owner") {
      return NextResponse.json({ error: "The account owner cannot be removed here." }, { status: 400 });
    }
    if (target.status === "invited") {
      await writePortalAudit({
        orgId: auth.session.orgId,
        actorType: "customer",
        actorId: auth.session.sub,
        action: "invite_cancelled",
        meta: { userId: target.id, email: target.email, role: target.role },
      });
      await prisma.customerUser.delete({ where: { id: target.id } });
      return NextResponse.json({ ok: true });
    }
    await prisma.customerUser.update({
      where: { id: target.id },
      data: { status: "disabled", inviteTokenHash: null, resetTokenHash: null, inviteExpiresAt: null },
    });
    await writePortalAudit({
      orgId: auth.session.orgId,
      actorType: "customer",
      actorId: auth.session.sub,
      action: "user_disabled",
      meta: { userId: target.id },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "restore_user") {
    if (!canManageUsers(auth.session.role)) {
      return NextResponse.json({ error: "Only the account owner can invite users." }, { status: 403 });
    }
    const userId = String(body.userId || "");
    const target = await prisma.customerUser.findFirst({
      where: { id: userId, orgId: auth.session.orgId },
    });
    if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
    if (target.role === "owner") {
      return NextResponse.json({ error: "The account owner cannot be restored here. Contact VynTech Solutions." }, { status: 400 });
    }
    if (target.status !== "disabled") {
      return NextResponse.json({ error: "Only a disabled login can be restored." }, { status: 400 });
    }
    if (!target.passwordHash) {
      return NextResponse.json({ error: "This person never finished their invitation. Send a new invite instead." }, { status: 409 });
    }
    await prisma.customerUser.update({
      where: { id: target.id },
      data: { status: "active", failedLogins: 0, lockedUntil: null },
    });
    await writePortalAudit({
      orgId: auth.session.orgId,
      actorType: "customer",
      actorId: auth.session.sub,
      action: "user_restored",
      meta: { userId: target.id },
    });
    return NextResponse.json({ ok: true });
  }

  if (!canManageUsers(auth.session.role)) {
    return NextResponse.json({ error: "Only the account owner can invite users." }, { status: 403 });
  }
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const role = String(body.role || "viewer");
  if (!name || !email.includes("@") || !isCustomerRole(role) || role === "owner") {
    return NextResponse.json({ error: "Enter a name, email, and a role other than owner." }, { status: 400 });
  }
  const existing = await prisma.customerUser.findUnique({
    where: { email },
    include: { org: { select: { name: true } } },
  });
  if (existing) return NextResponse.json({ error: existingPortalAccountError(existing) }, { status: 409 });
  const token = newToken();
  const user = await prisma.customerUser.create({
    data: {
      orgId: auth.session.orgId,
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
    orgId: auth.session.orgId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "user_invited",
    meta: { userId: user.id, role },
  });
  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status },
    emailed,
    inviteUrl: emailed ? null : inviteUrl(token),
  });
}
