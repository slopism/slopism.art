import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { getPhaseOrder } from "@/lib/manifesto-process";

type StrataViewProps = {
  data: ManifestoProcessData;
};

export function StrataView({ data }: StrataViewProps) {
  const orderedPhases = getPhaseOrder(data);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Commit Geology
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          {data.commits.total} commits record the full pipeline. Each phase is a visible stratum,
          not hidden scaffolding.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {orderedPhases.map((phase) => (
            <span
              key={phase}
              className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted"
            >
              {phase}: {data.commits.phaseCounts[phase]}
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Archive Mass
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.archive.directories.map((entry) => (
            <article
              key={entry.name}
              className="rounded-xl bg-[rgba(10,10,15,0.45)] px-4 py-3"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-ink uppercase">
                {entry.name}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {entry.fileCount} files · {entry.sizeKb} KB
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Chronological Log
        </p>
        <div className="mt-4 space-y-2">
          {data.commits.entries.map((entry) => (
            <article
              key={`${entry.hash}-${entry.subject}`}
              className="rounded-lg bg-[rgba(10,10,15,0.45)] px-3 py-2"
            >
              <p className="font-body text-[0.75rem] text-app-muted">
                {entry.date} · {entry.hash}
              </p>
              <p className="mt-1 font-body text-[0.8125rem] text-app-ink">{entry.subject}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
