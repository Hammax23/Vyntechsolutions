import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/require-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminApi(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || "");
  const status = String(body.status || "");
  if (!["open", "in_progress", "closed"].includes(status)) {
    return NextResponse.json({ error: "Choose a valid status." }, { status: 400 });
  }
  const updated = await prisma.customerSupportRequest.update({
    where: { id },
    data: { status },
  });
  return NextResponse.json({ request: updated });
}
