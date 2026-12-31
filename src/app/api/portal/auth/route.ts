import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { orgAccessClosed } from "@/lib/portal/accounts";
import { writePortalAudit } from "@/lib/portal/audit";
import { allowPortalRate, portalRequestIp } from "@/lib/portal/rate-limit";
import { decryptSecret, hashToken, newMfaCode, newToken } from "@/lib/portal/crypto";
import { sendPortalMagicEmail, sendPortalMfaEmail, sendPortalResetEmail } from "@/lib/portal/mail";
import {
  isCustomerRole,
  portalCookieName,
  portalCookieOptions,
  portalPendingCookieName,
  signPortalPending,
  signPortalSession,
  verifyPortalPending,
  verifyPortalSession,
} from "@/lib/portal/session";
import { verifyTotp } from "@/lib/portal/totp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LOCK_MS = 15 * 60 * 1000;

function publicUser(user: { id: string; name: string; email: string; role: string; orgId: string }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, orgId: user.orgId };
}

function needsTwoStep(user: { totpEnabled: boolean; twoStepEmail: boolean }) {
  return user.totpEnabled || user.twoStepEmail;
}

export async function GET(request: NextRequest) {
  const session = await verifyPortalSession(request.cookies.get(portalCookieName())?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.customerUser.findUnique({ where: { id: session.sub }, include: { org: true } });
  if (!user || user.status !== "active") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.org.status === "suspended" || user.org.status === "archived") {
    return NextResponse.json({ error: "This client account is closed." }, { status: 403 });
  }
  return NextResponse.json({ user: publicUser(user) });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "login");
  const ip = portalRequestIp(request);
  if ((action === "login" || action === "verify_two_step" || action === "consume_magic") && !allowPortalRate(`login:${ip}`, 8, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many sign-in attempts. Try again later." }, { status: 429 });
  }
  if ((action === "request_reset" || action === "request_mfa" || action === "request_magic") && !allowPortalRate(`${action}:${ip}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  }

  if (action === "logout") {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(portalCookieName(), "", { ...portalCookieOptions(), maxAge: 0 });
    response.cookies.set(portalPendingCookieName(), "", { ...portalCookieOptions(), maxAge: 0 });
    return response;
  }

  if (action === "request_reset") {
    const email = String(body.email || "").trim().toLowerCase();
    const user = email ? await prisma.customerUser.findUnique({ where: { email } }) : null;
    if (user && user.status === "active") {
      const token = newToken();
      await prisma.customerUser.update({
        where: { id: user.id },
        data: {
          resetTokenHash: hashToken(token),
          resetExpiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        },
      });
      try {
        await sendPortalResetEmail({ to: user.email, name: user.name, token });
      } catch {
        /* Do not reveal whether the account exists. */
      }
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "request_magic") {
    const email = String(body.email || "").trim().toLowerCase();
    const user = email ? await prisma.customerUser.findUnique({ where: { email }, include: { org: true } }) : null;
    if (user && user.status === "active" && !orgAccessClosed(user.org.status)) {
      const token = newToken();
      await prisma.customerUser.update({
        where: { id: user.id },
        data: {
          magicTokenHash: hashToken(token),
          magicExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      try {
        await sendPortalMagicEmail({ to: user.email, name: user.name, token });
      } catch {
        /* Do not reveal whether the account exists. */
      }
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "consume_magic") {
    const token = String(body.token || "");
    const user = await prisma.customerUser.findFirst({
      where: { magicTokenHash: hashToken(token), magicExpiresAt: { gt: new Date() } },
      include: { org: true },
    });
    if (!user || user.status !== "active") {
      return NextResponse.json({ error: "This sign-in link is invalid or expired." }, { status: 400 });
    }
    if (orgAccessClosed(user.org.status)) {
      return NextResponse.json({ error: "This client account is closed. Contact VynTech Solutions." }, { status: 403 });
    }
    await prisma.customerUser.update({
      where: { id: user.id },
      data: { magicTokenHash: null, magicExpiresAt: null, lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null },
    });
    if (needsTwoStep(user)) return startTwoStep(user);
    await writePortalAudit({ orgId: user.orgId, actorType: "customer", actorId: user.id, action: "login_magic" });
    return issueSession(user);
  }

  if (action === "reset") {
    const token = String(body.token || "");
    const password = String(body.password || "");
    if (password.length < 10) {
      return NextResponse.json({ error: "Password must be at least 10 characters." }, { status: 400 });
    }
    const user = await prisma.customerUser.findFirst({
      where: { resetTokenHash: hashToken(token), resetExpiresAt: { gt: new Date() } },
    });
    if (!user) return NextResponse.json({ error: "This reset link is invalid or expired." }, { status: 400 });
    await prisma.customerUser.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(password, 12),
        passwordChangedAt: new Date(),
        resetTokenHash: null,
        resetExpiresAt: null,
        failedLogins: 0,
        lockedUntil: null,
      },
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "accept_invite") {
    const token = String(body.token || "");
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    if (password.length < 10) {
      return NextResponse.json({ error: "Password must be at least 10 characters." }, { status: 400 });
    }
    const user = await prisma.customerUser.findFirst({
      where: { inviteTokenHash: hashToken(token), inviteExpiresAt: { gt: new Date() } },
      include: { org: true },
    });
    if (!user || user.status !== "invited") {
      return NextResponse.json({ error: "This invitation is invalid, cancelled, or expired." }, { status: 400 });
    }
    if (orgAccessClosed(user.org.status)) {
      return NextResponse.json({ error: "This client account is closed. Contact VynTech Solutions." }, { status: 403 });
    }
    const updated = await prisma.customerUser.update({
      where: { id: user.id },
      data: {
        name: name || user.name,
        passwordHash: await bcrypt.hash(password, 12),
        passwordChangedAt: new Date(),
        status: "active",
        inviteTokenHash: null,
        inviteExpiresAt: null,
        lastLoginAt: new Date(),
      },
    });
    await prisma.customerOrg.update({
      where: { id: updated.orgId },
      data: { status: "active" },
    });
    await writePortalAudit({
      orgId: updated.orgId,
      actorType: "customer",
      actorId: updated.id,
      action: "invite_accepted",
    });
    return issueSession(updated);
  }

  if (action === "request_mfa") {
    const session = await verifyPortalSession(request.cookies.get(portalCookieName())?.value);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const user = await prisma.customerUser.findUnique({ where: { id: session.sub } });
    if (!user || user.status !== "active") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const sent = await sendLoginCode(user);
    if (!sent) {
      return NextResponse.json(
        { error: "The security code could not be emailed. Contact VynTech Solutions." },
        { status: 503 }
      );
    }
    await writePortalAudit({
      orgId: user.orgId,
      actorType: "customer",
      actorId: user.id,
      action: "mfa_requested",
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "verify_two_step") {
    const pendingId = await verifyPortalPending(request.cookies.get(portalPendingCookieName())?.value);
    if (!pendingId) return NextResponse.json({ error: "Sign in again to enter your code." }, { status: 401 });
    const user = await prisma.customerUser.findUnique({ where: { id: pendingId }, include: { org: true } });
    if (!user || user.status !== "active") return NextResponse.json({ error: "Sign in again to enter your code." }, { status: 401 });
    if (orgAccessClosed(user.org.status)) {
      return NextResponse.json({ error: "This client account is closed. Contact VynTech Solutions." }, { status: 403 });
    }
    const code = String(body.code || "").trim();
    const backup = String(body.backup || "").trim().toLowerCase();
    let ok = false;
    if (user.totpEnabled) {
      const secret = decryptSecret(user.totpSecretCipher);
      ok = Boolean(secret && verifyTotp(secret, code));
    }
    if (!ok && code) {
      ok = Boolean(user.mfaCodeHash && user.mfaExpiresAt && user.mfaExpiresAt.getTime() > Date.now() && user.mfaCodeHash === hashToken(code));
    }
    if (!ok && backup) {
      const hashed = hashToken(backup);
      ok = user.totpBackupHashes.includes(hashed);
      if (ok) {
        await prisma.customerUser.update({
          where: { id: user.id },
          data: { totpBackupHashes: user.totpBackupHashes.filter((item) => item !== hashed) },
        });
      }
    }
    if (!ok) return NextResponse.json({ error: "That code is incorrect or expired." }, { status: 401 });
    await prisma.customerUser.update({
      where: { id: user.id },
      data: { mfaCodeHash: null, mfaExpiresAt: null, lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null },
    });
    await writePortalAudit({ orgId: user.orgId, actorType: "customer", actorId: user.id, action: "login_two_step" });
    return issueSession(user);
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = email ? await prisma.customerUser.findUnique({ where: { email }, include: { org: true } }) : null;
  if (!user || !user.passwordHash) {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return NextResponse.json({ error: "This account is temporarily locked. Try again later." }, { status: 423 });
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const failed = user.failedLogins + 1;
    await prisma.customerUser.update({
      where: { id: user.id },
      data: {
        failedLogins: failed,
        lockedUntil: failed >= 5 ? new Date(Date.now() + LOCK_MS) : null,
      },
    });
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
  if (user.status !== "active") {
    return NextResponse.json({ error: "This login has been disabled. Contact VynTech Solutions." }, { status: 403 });
  }
  if (orgAccessClosed(user.org.status)) {
    return NextResponse.json({ error: "This client account is closed. Contact VynTech Solutions." }, { status: 403 });
  }
  if (needsTwoStep(user)) return startTwoStep(user);
  await prisma.customerUser.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await writePortalAudit({
    orgId: user.orgId,
    actorType: "customer",
    actorId: user.id,
    action: "login",
  });
  return issueSession(user);
}

async function sendLoginCode(user: { id: string; email: string; name: string }) {
  const code = newMfaCode();
  await prisma.customerUser.update({
    where: { id: user.id },
    data: {
      mfaCodeHash: hashToken(code),
      mfaExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
  try {
    await sendPortalMfaEmail({ to: user.email, name: user.name, code });
    return true;
  } catch {
    return false;
  }
}

async function startTwoStep(user: { id: string; email: string; name: string; totpEnabled: boolean }) {
  if (!user.totpEnabled) {
    const sent = await sendLoginCode(user);
    if (!sent) {
      return NextResponse.json({ error: "The security code could not be emailed. Contact VynTech Solutions." }, { status: 503 });
    }
  }
  const response = NextResponse.json({
    needsTwoStep: true,
    method: user.totpEnabled ? "totp" : "email",
  });
  response.cookies.set(portalPendingCookieName(), await signPortalPending(user.id), {
    ...portalCookieOptions(),
    maxAge: 10 * 60,
  });
  return response;
}

async function issueSession(user: { id: string; name: string; email: string; role: string; orgId: string }) {
  if (!isCustomerRole(user.role)) {
    return NextResponse.json({ error: "Account role is invalid." }, { status: 400 });
  }
  const token = await signPortalSession({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    orgId: user.orgId,
    sid: newToken().slice(0, 24),
  });
  const response = NextResponse.json({ user: publicUser(user) });
  response.cookies.set(portalCookieName(), token, portalCookieOptions());
  response.cookies.set(portalPendingCookieName(), "", { ...portalCookieOptions(), maxAge: 0 });
  return response;
}
