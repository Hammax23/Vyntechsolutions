import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canManageUsers } from "@/lib/portal/acl";
import { writePortalAudit } from "@/lib/portal/audit";
import { hashToken, newToken } from "@/lib/portal/crypto";
import { inviteUrl, sendPortalInviteEmail } from "@/lib/portal/mail";
import { requirePortalApi } from "@/lib/portal/require";
import { isCustomerRole } from "@/lib/portal/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canManageUsers(auth.session.role)) {
    return NextResponse.json({ error: "Only the account owner can invite users." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  if (String(body.action || "") === "disable_user") {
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
    await prisma.customerUser.update({
      where: { id: target.id },
      data: { status: "disabled", inviteTokenHash: null, resetTokenHash: null },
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
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const role = String(body.role || "viewer");
  if (!name || !email.includes("@") || !isCustomerRole(role) || role === "owner") {
    return NextResponse.json({ error: "Enter a name, email, and a role other than owner." }, { status: 400 });
  }
  const existing = await prisma.customerUser.findUnique({ where: { email } });
  if (existing) return NextResponse.json({ error: "That email already has a portal account." }, { status: 409 });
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
