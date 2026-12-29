"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import VynTechLogo from "@/components/VynTechLogo";
import { COMPANY_EMAIL, COMPANY_PHONE_DISPLAY } from "@/lib/company";
import { PORTAL_ADDRESS, projectNoun, serviceUsesDomain, serviceUsesEmail } from "@/lib/portal/format";

export default function PortalShell({
  name,
  orgName,
  sessionExpiresAt,
  properties,
  children,
}: {
  name: string;
  orgName: string;
  sessionExpiresAt: number;
  properties: { id: string; name: string; serviceType?: string; emailIncluded?: boolean; domainName?: string | null }[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  const selectedId = search.get("property") || properties[0]?.id || "";
  const selected = properties.find((item) => item.id === selectedId) || properties[0];
  const serviceType = selected?.serviceType || "web-development";
  const propertyQuery = selectedId ? `?property=${encodeURIComponent(selectedId)}` : "";
  const [sessionWarning, setSessionWarning] = useState(false);

  useEffect(() => {
    const warnAt = sessionExpiresAt * 1000 - 5 * 60 * 1000;
    const delay = Math.max(warnAt - Date.now(), 0);
    const timer = window.setTimeout(() => setSessionWarning(true), delay);
    return () => window.clearTimeout(timer);
  }, [sessionExpiresAt]);

  const links = useMemo(() => {
    const nav = [
      { href: "/portal", label: "Home" },
      { href: "/portal/website", label: projectNoun(serviceType) },
      ...(serviceUsesDomain(serviceType) || selected?.domainName ? [{ href: "/portal/domain", label: "Domain" }] : []),
      ...(serviceUsesEmail(serviceType) || selected?.emailIncluded ? [{ href: "/portal/email", label: "Email" }] : []),
      { href: "/portal/billing", label: "Billing" },
      { href: "/portal/files", label: "Files" },
      { href: "/portal/support", label: "Support" },
      { href: "/portal/transfer", label: "Transfer" },
      { href: "/portal/account", label: "Account" },
    ];
    return nav.map((item) => ({ ...item, href: `${item.href}${item.href === "/portal/account" ? "" : propertyQuery}` }));
  }, [propertyQuery, selected?.domainName, selected?.emailIncluded, serviceType]);

  async function logout() {
    await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/portal/login");
    router.refresh();
  }

  function switchProperty(id: string) {
    const params = new URLSearchParams(search.toString());
    params.set("property", id);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="min-h-screen bg-[#f6f8fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-md border border-slate-200 px-3 py-2 text-sm lg:hidden"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
            >
              Menu
            </button>
            <VynTechLogo darkText />
          </div>
          <div className="flex items-center gap-3">
            {properties.length > 1 ? (
              <label className="text-sm text-slate-600">
                Project
                <select
                  className="ml-2 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  value={selectedId || ""}
                  onChange={(event) => switchProperty(event.target.value)}
                >
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="hidden text-right lg:block">
              <p className="text-sm font-medium">{name}</p>
              <p className="text-xs text-slate-500">{orgName}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055FF]"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {sessionWarning ? (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          Your session will end soon. Save any unfinished work, then sign in again if needed.
        </p>
      ) : null}
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 lg:flex-row">
        <nav
          className={`${open ? "block" : "hidden"} w-full shrink-0 lg:block lg:w-52`}
          aria-label="Client portal"
        >
          <ul className="space-y-1 rounded-xl border border-slate-200 bg-white p-2">
            {links.map((item) => {
              const active = pathname === item.href.split("?")[0];
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className={`block rounded-lg px-3 py-2 text-sm ${
                      active ? "bg-[#0055FF] font-medium text-white" : "text-slate-700 hover:bg-slate-50"
                    }`}
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <main id="portal-main" className="min-w-0 flex-1">{children}</main>
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 text-sm text-slate-600">
          <p>VynTech Solutions · {PORTAL_ADDRESS}</p>
          <p>
            {COMPANY_EMAIL} · {COMPANY_PHONE_DISPLAY}
          </p>
        </div>
      </footer>
    </div>
  );
}
