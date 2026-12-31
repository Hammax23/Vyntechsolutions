import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canOpenSupport } from "@/lib/portal/acl";
import { writePortalAudit } from "@/lib/portal/audit";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!canOpenSupport(auth.session.role)) {
    return NextResponse.json({ error: "Your role cannot open support requests." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "create");

  if (action === "reply" || action === "close") {
    const id = String(body.id || "");
    const existing = await prisma.customerSupportRequest.findFirst({
      where: { id, orgId: auth.session.orgId },
    });
    if (!existing) return NextResponse.json({ error: "Request not found." }, { status: 404 });
    if (action === "close") {
      const updated = await prisma.customerSupportRequest.update({
        where: { id: existing.id },
        data: { status: "closed" },
      });
      return NextResponse.json({ request: updated });
    }
    const message = String(body.message || "").trim();
    if (message.length < 2) return NextResponse.json({ error: "Write a reply." }, { status: 400 });
    if (existing.status === "closed") {
      return NextResponse.json({ error: "This request is closed." }, { status: 400 });
    }
    await prisma.customerSupportMessage.create({
      data: {
        requestId: existing.id,
        authorType: "customer",
        authorId: auth.session.sub,
        authorName: auth.session.name,
        body: message,
      },
    });
    const updated = await prisma.customerSupportRequest.update({
      where: { id: existing.id },
      data: { status: existing.status === "open" ? "in_progress" : existing.status },
    });
    return NextResponse.json({ request: updated });
  }

  const subject = String(body.subject || "").trim();
  const message = String(body.message || "").trim();
  const propertyId = String(body.propertyId || "").trim() || null;
  if (subject.length < 3 || message.length < 8) {
    return NextResponse.json({ error: "Enter a subject and a short description." }, { status: 400 });
  }
  if (propertyId) {
    const property = await prisma.customerProperty.findFirst({
      where: { id: propertyId, orgId: auth.session.orgId },
    });
    if (!property) return NextResponse.json({ error: "Website not found." }, { status: 404 });
  }
  const created = await prisma.customerSupportRequest.create({
    data: {
      orgId: auth.session.orgId,
      propertyId,
      userId: auth.session.sub,
      subject,
      message,
      messages: {
        create: {
          authorType: "customer",
          authorId: auth.session.sub,
          authorName: auth.session.name,
          body: message,
        },
      },
    },
  });
  await writePortalAudit({
    orgId: auth.session.orgId,
    propertyId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "support_opened",
    meta: { requestId: created.id },
  });
  return NextResponse.json({ request: created });
}
