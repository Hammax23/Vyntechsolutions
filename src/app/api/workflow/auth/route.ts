import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  applyWorkflowCookie,
  clearWorkflowCookieOn,
  getWorkflowSession,
  signWorkflowToken,
  verifyPassword,
} from "@/lib/workflow-auth";
import { publicStaff } from "@/lib/workflow-progress";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getWorkflowSession();
  if (!session) return NextResponse.json({ user: null });
  const staff = await prisma.staffUser.findUnique({ where: { id: session.sub } });
  if (!staff || !staff.isActive) {
    const res = NextResponse.json({ user: null });
    clearWorkflowCookieOn(res);
    return res;
  }
  return NextResponse.json({ user: publicStaff(staff) });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const step = body.step as string;

  if (step === "logout") {
    const res = NextResponse.json({ success: true });
    clearWorkflowCookieOn(res);
    return res;
  }

  if (step !== "login") {
    return NextResponse.json({ error: "Invalid step" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  const staff = await prisma.staffUser.findUnique({ where: { email } });
  if (!staff || !staff.isActive) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const ok = await verifyPassword(password, staff.passwordHash);
  if (!ok) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const token = await signWorkflowToken({
    sub: staff.id,
    email: staff.email,
    name: staff.name,
  });
  const res = NextResponse.json({ success: true, user: publicStaff(staff) });
  applyWorkflowCookie(res, token);
  return res;
}
