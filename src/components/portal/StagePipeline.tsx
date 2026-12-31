import type { PortalStage } from "@/lib/portal/stage";

export default function StagePipeline({ stage }: { stage: PortalStage }) {
  if (stage.empty || stage.steps.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4">
        <p className="text-sm font-medium text-slate-900">{stage.label}</p>
        <p className="mt-1 text-sm text-slate-600">{stage.note}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Delivery stage</p>
          <p className="mt-1 text-base font-semibold text-slate-900">{stage.label}</p>
        </div>
        {stage.progress !== null ? (
          <p className="text-sm font-medium text-slate-700">{stage.progress}% complete</p>
        ) : null}
      </div>
      {stage.progress !== null ? (
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div className="h-full rounded-full bg-[#0055FF]" style={{ width: `${stage.progress}%` }} />
        </div>
      ) : null}
      {stage.status ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">{stage.note}</p>
      ) : (
        <p className="text-sm text-slate-600">{stage.note}</p>
      )}
      <ol className="hidden gap-2 lg:grid" style={{ gridTemplateColumns: `repeat(${stage.steps.length}, minmax(0, 1fr))` }}>
        {stage.steps.map((step, index) => (
          <li key={step.key} className="relative min-w-0">
            {index < stage.steps.length - 1 ? (
              <span
                className={`absolute left-[calc(50%+14px)] right-[calc(-50%+14px)] top-3.5 h-0.5 ${
                  step.state === "done" ? "bg-emerald-400" : "bg-slate-200"
                }`}
              />
            ) : null}
            <div className="relative flex flex-col items-center text-center">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                  step.state === "current"
                    ? "bg-[#0055FF] text-white"
                    : step.state === "done"
                      ? "bg-emerald-500 text-white"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {step.state === "done" ? "✓" : index + 1}
              </span>
              <span className={`mt-2 text-xs font-medium ${step.state === "current" ? "text-[#0055FF]" : "text-slate-700"}`}>
                {step.label}
              </span>
            </div>
          </li>
        ))}
      </ol>
      <ol className="space-y-3 lg:hidden">
        {stage.steps.map((step, index) => (
          <li key={step.key} className="flex gap-3">
            <span
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                step.state === "current"
                  ? "bg-[#0055FF] text-white"
                  : step.state === "done"
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-200 text-slate-600"
              }`}
            >
              {step.state === "done" ? "✓" : index + 1}
            </span>
            <div>
              <p className={`text-sm font-medium ${step.state === "current" ? "text-[#0055FF]" : "text-slate-900"}`}>{step.label}</p>
              <p className="text-xs text-slate-500">{step.note}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
