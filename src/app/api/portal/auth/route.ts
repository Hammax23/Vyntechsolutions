import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { writePortalAudit } from "@/lib/portal/audit";
import { allowPortalRate, portalRequestIp } from "@/lib/portal/rate-limit";
import { hashToken, newMfaCode, newToken } from "@/lib/portal/crypto";
import { sendPortalMfaEmail, sendPortalResetEmail } from "@/lib/portal/mail";
import {
  isCustomerRole,
  portalCookieName,
  portalCookieOptions,
  signPortalSession,
  verifyPortalSession,
} from "@/lib/portal/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LOCK_MS = 15 * 60 * 1000;

function publicUser(user: { id: string; name: string; email: string; role: string; orgId: string }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, orgId: user.orgId };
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
  if (action === "login" && !allowPortalRate(`login:${ip}`, 8, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many sign-in attempts. Try again later." }, { status: 429 });
  }
  if ((action === "request_reset" || action === "request_mfa") && !allowPortalRate(`${action}:${ip}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  }

  if (action === "logout") {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(portalCookieName(), "", { ...portalCookieOptions(), maxAge: 0 });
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
    });
    if (!user) return NextResponse.json({ error: "This invitation is invalid or expired." }, { status: 400 });
    const updated = await prisma.customerUser.update({
      where: { id: user.id },
      data: {
        name: name || user.name,
        passwordHash: await bcrypt.hash(password, 12),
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
    } catch {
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

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const user = email ? await prisma.customerUser.findUnique({ where: { email }, include: { org: true } }) : null;
  if (!user || !user.passwordHash || user.status !== "active") {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
  if (user.org.status === "suspended" || user.org.status === "archived") {
    return NextResponse.json({ error: "This client account is closed." }, { status: 403 });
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
  return response;
}
