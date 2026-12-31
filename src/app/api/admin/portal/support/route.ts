import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { notifyPortalUsers } from "@/lib/portal/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || "");
  const status = String(body.status || "");
  const reply = String(body.reply || "").trim();
  const existing = await prisma.customerSupportRequest.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Support request not found." }, { status: 404 });
  if (status && !["open", "in_progress", "closed"].includes(status)) {
    return NextResponse.json({ error: "Choose a valid status." }, { status: 400 });
  }
  if (!status && reply.length < 2) {
    return NextResponse.json({ error: "Write a reply or choose a status." }, { status: 400 });
  }
  try {
    if (reply.length >= 2) {
      await prisma.customerSupportMessage.create({
        data: {
          requestId: existing.id,
          authorType: "staff",
          authorName: "VynTech Solutions",
          body: reply,
        },
      });
    }
    const updated = await prisma.customerSupportRequest.update({
      where: { id },
      data: { status: status || (existing.status === "open" ? "in_progress" : existing.status) },
    });
    if (reply.length >= 2) {
      await notifyPortalUsers({
        orgId: existing.orgId,
        pref: "approval",
        roles: ["owner", "billing", "technical", "viewer"],
        subject: `Reply on ${existing.subject}`,
        detail: `VynTech replied to your support request: ${existing.subject}.`,
        href: `/portal/support?request=${existing.id}`,
      });
    }
    return NextResponse.json({ request: updated });
  } catch (error) {
    console.error("Admin portal support update failed", error);
    return NextResponse.json({ error: "Support request could not be updated. Please try again." }, { status: 500 });
  }
}
