import { redirect } from "next/navigation";

export default function PortalEmailPage({ searchParams }: { searchParams: { property?: string } }) {
  redirect(searchParams.property ? `/portal/domains?property=${encodeURIComponent(searchParams.property)}` : "/portal/domains");
}
