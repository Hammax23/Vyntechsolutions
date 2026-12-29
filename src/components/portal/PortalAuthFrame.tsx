import VynTechLogo from "@/components/VynTechLogo";
import { COMPANY_EMAIL, COMPANY_PHONE_DISPLAY } from "@/lib/company";
import { PORTAL_ADDRESS } from "@/lib/portal/format";

export default function PortalAuthFrame({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col bg-[#f6f8fc] text-slate-900">
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <VynTechLogo darkText />
          <h1 className="mt-6 text-2xl font-semibold text-slate-900">{title}</h1>
          {intro ? <p className="mt-2 text-sm text-slate-600">{intro}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
      </div>
      <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-sm text-slate-600">
        <p>VynTech Solutions · {PORTAL_ADDRESS}</p>
        <p>
          {COMPANY_EMAIL} · {COMPANY_PHONE_DISPLAY}
        </p>
      </footer>
    </main>
  );
}
