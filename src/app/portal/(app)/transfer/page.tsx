import { requirePortalPage } from "@/lib/portal/page-data";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PortalTransferPage({ searchParams }: { searchParams: { property?: string } }) {
  await requirePortalPage(searchParams.property);
  redirect(searchParams.property ? `/portal?property=${encodeURIComponent(searchParams.property)}` : "/portal");
}
