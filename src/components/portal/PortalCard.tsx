export function PortalPageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <header className="space-y-2">
      {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0055FF]">{eyebrow}</p> : null}
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{title}</h1>
      {description ? <p className="max-w-3xl text-sm leading-6 text-slate-600">{description}</p> : null}
    </header>
  );
}

export function PortalMetric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function PortalCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {description ? <p className="text-sm text-slate-600">{description}</p> : null}
      </div>
      <div className="mt-4 space-y-3 text-sm text-slate-700">{children}</div>
    </section>
  );
}

export function PortalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 py-2.5 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-900 sm:text-right">{value}</span>
    </div>
  );
}

export function LockedNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      {children}
    </p>
  );
}

export function PortalBadge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "blue" | "green" | "amber" | "slate";
}) {
  const styles = {
    blue: "bg-[#0055FF]/10 text-[#0055FF]",
    green: "bg-emerald-50 text-emerald-800",
    amber: "bg-amber-50 text-amber-900",
    slate: "bg-slate-100 text-slate-700",
  }[tone];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${styles}`}>{children}</span>;
}
