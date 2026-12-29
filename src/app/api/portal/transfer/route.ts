import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { canStartTransfer } from "@/lib/portal/acl";
import { writePortalAudit } from "@/lib/portal/audit";
import { decryptSecret } from "@/lib/portal/crypto";
import { verifyCustomerMfa } from "@/lib/portal/mfa";
import { allowPortalRate, portalRequestIp } from "@/lib/portal/rate-limit";
import { requirePortalApi } from "@/lib/portal/require";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requirePortalApi(request);
  if ("response" in auth) return auth.response;
  if (!allowPortalRate(`transfer:${auth.session.sub}:${portalRequestIp(request)}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many transfer requests. Try again later." }, { status: 429 });
  }
  if (!canStartTransfer(auth.session.role)) {
    return NextResponse.json({ error: "Only the account owner can start a transfer." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "start");
  const propertyId = String(body.propertyId || "");
  const property = await prisma.customerProperty.findFirst({
    where: { id: propertyId, orgId: auth.session.orgId },
  });
  if (!property) return NextResponse.json({ error: "Website not found." }, { status: 404 });
  if (property.ownershipStatus !== "owned") {
    return NextResponse.json({ error: "Transfer is available after full payment and handover." }, { status: 403 });
  }
  if (property.transferFrozen) {
    return NextResponse.json({ error: "Transfer is paused while a payment review is open." }, { status: 409 });
  }

  const mfaOk = await verifyCustomerMfa(auth.session.sub, String(body.code || ""));
  if (!mfaOk) {
    return NextResponse.json({ error: "Enter the security code sent to your email." }, { status: 401 });
  }

  if (action === "reveal_domain_code") {
    const open = await prisma.customerTransferRequest.findFirst({
      where: {
        propertyId,
        orgId: auth.session.orgId,
        moveDomain: true,
        domainAuthReleasedAt: { not: null },
        status: { notIn: ["closed", "cancelled"] },
      },
    });
    if (!open || !property.capDomainTransfer) {
      return NextResponse.json({ error: "Domain authorization is not released yet." }, { status: 403 });
    }
    const code = decryptSecret(property.domainAuthCipher);
    if (!code) return NextResponse.json({ error: "Domain authorization is not available." }, { status: 404 });
    await writePortalAudit({
      orgId: auth.session.orgId,
      propertyId,
      actorType: "customer",
      actorId: auth.session.sub,
      action: "domain_auth_viewed",
    });
    return NextResponse.json({ code });
  }

  if (action === "confirm") {
    const transferId = String(body.transferId || "");
    const transfer = await prisma.customerTransferRequest.findFirst({
      where: { id: transferId, orgId: auth.session.orgId, propertyId },
    });
    if (!transfer) return NextResponse.json({ error: "Transfer request not found." }, { status: 404 });
    if (transfer.status !== "package_ready" && transfer.status !== "cutover" && transfer.status !== "downloaded") {
      return NextResponse.json(
        { error: "Confirm only after VynTech marks the handover package ready." },
        { status: 409 }
      );
    }
    const managedHosting = transfer.moveHosting ? false : property.managedHosting;
    const managedEmail = transfer.moveEmail ? false : property.managedEmail;
    const managedMaintenance = transfer.moveMaintenance ? false : property.managedMaintenance;
    const domainManagedBy = transfer.moveDomain ? "customer" : property.domainManagedBy;
    const stillManaged = managedHosting || managedEmail || managedMaintenance || domainManagedBy === "vyntech";
    await prisma.customerTransferRequest.update({
      where: { id: transfer.id },
      data: { status: "confirmed", confirmedAt: new Date() },
    });
    await prisma.customerProperty.update({
      where: { id: propertyId },
      data: {
        status: stillManaged ? "owned_managed" : "transferred",
        managedHosting,
        managedEmail,
        managedMaintenance,
        domainManagedBy,
        domainAuthCipher: transfer.moveDomain ? null : property.domainAuthCipher,
      },
    });
    await writePortalAudit({
      orgId: auth.session.orgId,
      propertyId,
      actorType: "customer",
      actorId: auth.session.sub,
      action: "transfer_confirmed",
      meta: { transferId: transfer.id },
    });
    return NextResponse.json({ ok: true });
  }

  const moveHosting = Boolean(body.moveHosting);
  const moveDomain = Boolean(body.moveDomain);
  const moveEmail = Boolean(body.moveEmail);
  const moveMaintenance = Boolean(body.moveMaintenance);
  if (!moveHosting && !moveDomain && !moveEmail && !moveMaintenance) {
    return NextResponse.json({ error: "Choose at least one service to move." }, { status: 400 });
  }
  if (moveDomain && !property.capDomainTransfer) {
    return NextResponse.json({ error: "Domain transfer is not available for this website." }, { status: 400 });
  }
  const openTransfer = await prisma.customerTransferRequest.findFirst({
    where: { propertyId, status: { notIn: ["closed", "cancelled", "confirmed"] } },
  });
  if (openTransfer) {
    return NextResponse.json({ error: "A transfer request is already open for this website." }, { status: 409 });
  }
  const created = await prisma.customerTransferRequest.create({
    data: {
      orgId: auth.session.orgId,
      propertyId,
      userId: auth.session.sub,
      moveHosting,
      moveDomain,
      moveEmail,
      moveMaintenance,
      customerNote: String(body.note || "").trim() || null,
    },
  });
  await prisma.customerProperty.update({
    where: { id: propertyId },
    data: { status: "transfer_in_progress" },
  });
  await writePortalAudit({
    orgId: auth.session.orgId,
    propertyId,
    actorType: "customer",
    actorId: auth.session.sub,
    action: "transfer_started",
    meta: { transferId: created.id, moveHosting, moveDomain, moveEmail, moveMaintenance },
  });
  return NextResponse.json({ transfer: created });
}
