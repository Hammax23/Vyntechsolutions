import { redirect } from "next/navigation";
import { isSeoService } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalWebsitePage({ searchParams }: { searchParams: { property?: string } }) {
  const { selected, properties } = await requirePortalPage(searchParams.property);
  const project = properties.find((item) => item.id === selected?.id && !isSeoService(item.serviceType))
    || properties.find((item) => !isSeoService(item.serviceType));
  redirect(project ? `/portal/projects/${project.id}` : "/portal/projects");
}
