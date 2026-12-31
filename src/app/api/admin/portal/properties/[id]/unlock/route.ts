import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { writePortalAudit } from "@/lib/portal/audit";
import { savePortalFile } from "@/lib/portal/files";
import { checkPropertyPayment, inventoryGaps, ownerLoginIssued } from "@/lib/portal/ownership";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  if (auth.session.role !== "owner") {
    return NextResponse.json({ error: "Only the owner can unlock ownership." }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  if (body.confirm !== true) {
    return NextResponse.json({ error: "Confirm ownership unlock before continuing." }, { status: 400 });
  }
  const property = await prisma.customerProperty.findUnique({
    where: { id: params.id },
    include: { org: { include: { users: true } }, assets: true },
  });
  if (!property) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (property.serviceType === "seo-digital-marketing") {
    return NextResponse.json(
      { error: "SEO is a managed retainer. Website ownership unlock does not apply to this service." },
      { status: 409 }
    );
  }
  if (property.ownershipStatus === "owned") {
    return NextResponse.json({ error: "Ownership is already unlocked." }, { status: 409 });
  }
  const payment = await checkPropertyPayment(property);
  const gaps = inventoryGaps(
    property,
    ownerLoginIssued(property.org.users),
    property.assets.length
  );
  if (!payment.paid) {
    return NextResponse.json({ error: payment.detail }, { status: 409 });
  }
  if (!property.handoverReady || gaps.length > 0) {
    return NextResponse.json(
      { error: gaps[0] || "Mark the handover package ready after the inventory is complete." },
      { status: 409 }
    );
  }
  const updated = await prisma.customerProperty.update({
    where: { id: property.id },
    data: {
      ownershipStatus: "owned",
      ownershipUnlockedAt: new Date(),
      ownershipUnlockedBy: auth.session.sub,
      paidInvoiceRefs: payment.invoiceRefs.join(", ") || property.paidInvoiceRefs,
      fullPaymentConfirmed: true,
      inventoryComplete: true,
      status: property.serviceSuspended ? "suspended_service" : "owned_managed",
    },
  });
  const receipt = [
    "VynTech Solutions ownership receipt",
    `Project: ${property.name}`,
    `Customer: ${property.org.name}`,
    `Unlocked: ${updated.ownershipUnlockedAt?.toISOString() || ""}`,
    `Invoices: ${payment.invoiceRefs.join(", ") || "Confirmed by VynTech"}`,
    `Domain: ${property.domainName || "Not recorded"}`,
    "The customer owns the delivered project. VynTech Solutions manages services only while the customer chooses to stay.",
  ].join("\n");
  const savedReceipt = await savePortalFile({
    propertyId: property.id,
    fileName: "ownership-receipt.txt",
    bytes: Buffer.from(receipt, "utf8"),
  });
  await prisma.customerHandoverAsset.create({
    data: {
      propertyId: property.id,
      kind: "receipt",
      fileName: "ownership-receipt.txt",
      storagePath: savedReceipt.storagePath,
      mimeType: "text/plain",
      byteSize: savedReceipt.byteSize,
      checksum: savedReceipt.checksum,
      availableBeforeOwnership: false,
      uploadedBy: auth.session.sub,
    },
  });
  await writePortalAudit({
    orgId: property.orgId,
    propertyId: property.id,
    actorType: "staff",
    actorId: auth.session.sub,
    action: "ownership_unlocked",
    meta: { invoiceRefs: payment.invoiceRefs },
  });
  const { domainAuthCipher: _hidden, ...safe } = updated;
  return NextResponse.json({ property: safe });
}
