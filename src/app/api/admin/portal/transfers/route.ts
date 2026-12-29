import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { writePortalAudit } from "@/lib/portal/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STAFF_STATUSES = new Set(["identity_checked", "package_ready", "cutover", "closed", "cancelled"]);

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || "");
  const status = String(body.status || "");
  const transfer = await prisma.customerTransferRequest.findUnique({ where: { id } });
  if (!transfer) return NextResponse.json({ error: "Transfer not found." }, { status: 404 });

  if (body.releaseDomainAuth === true) {
    if (auth.session.role !== "owner") {
      return NextResponse.json({ error: "Only the owner can release domain authorization." }, { status: 403 });
    }
    if (!transfer.moveDomain) {
      return NextResponse.json({ error: "This request does not include a domain transfer." }, { status: 400 });
    }
    const property = await prisma.customerProperty.findUnique({ where: { id: transfer.propertyId } });
    if (!property?.domainAuthCipher) {
      return NextResponse.json({ error: "Store the domain authorization code first." }, { status: 409 });
    }
    await prisma.customerTransferRequest.update({
      where: { id },
      data: { domainAuthReleasedAt: new Date(), status: "package_ready" },
    });
    await writePortalAudit({
      orgId: transfer.orgId,
      propertyId: transfer.propertyId,
      actorType: "staff",
      actorId: auth.session.sub,
      action: "domain_auth_released",
      meta: { transferId: id },
    });
    return NextResponse.json({ ok: true });
  }

  if (!STAFF_STATUSES.has(status)) {
    return NextResponse.json({ error: "Choose a valid transfer status." }, { status: 400 });
  }
  if (status === "closed" && transfer.status !== "confirmed") {
    return NextResponse.json({ error: "Close the transfer only after the customer confirms the new provider is live." }, { status: 409 });
  }
  if (status === "cancelled" && (transfer.status === "confirmed" || transfer.status === "closed")) {
    return NextResponse.json({ error: "A confirmed transfer cannot be cancelled." }, { status: 409 });
  }
  const updated = await prisma.customerTransferRequest.update({
    where: { id },
    data: {
      status,
      staffNote: String(body.staffNote || "").trim() || transfer.staffNote,
    },
  });
  if (status === "cancelled") {
    await prisma.customerProperty.update({
      where: { id: transfer.propertyId },
      data: { status: "owned_managed" },
    });
  }
  await writePortalAudit({
    orgId: transfer.orgId,
    propertyId: transfer.propertyId,
    actorType: "staff",
    actorId: auth.session.sub,
    action: "transfer_updated",
    meta: { transferId: id, status },
  });
  return NextResponse.json({ transfer: updated });
}
