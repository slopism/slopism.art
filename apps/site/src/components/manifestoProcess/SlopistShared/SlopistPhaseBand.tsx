import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { getPhaseSnapshots, getPhaseTotals } from "./utils";

type SlopistPhaseBandProps = {
  data: ManifestoProcessData;
  compact?: boolean;
};

export function SlopistPhaseBand({ data, compact }: SlopistPhaseBandProps) {
  const phases = getPhaseSnapshots(data);
  const totals = getPhaseTotals(data);

  return (
    <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Full Genealogy Ledger
        </p>
        <p className="font-body text-[0.75rem] text-app-muted">
          Produced {totals.produced} · Selected {totals.selected} · Dead paths {totals.discarded}
        </p>
      </div>
      <div className={compact ? "mt-4 flex flex-wrap gap-2" : "mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"}>
        {phases.map((phase) => (
          <article
            key={phase.key}
            className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
          >
            <p className="font-display text-[0.625rem] tracking-[0.12em] uppercase text-app-subtle">
              {phase.label}
            </p>
            <p className="mt-1 font-body text-[0.75rem] text-app-muted">
              {phase.produced} generated · {phase.selected} kept · {phase.discarded} buried
            </p>
            <p className="mt-1 font-display text-[0.625rem] tracking-[0.1em] text-app-accent uppercase">
              Survival {phase.survivalRate}%
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
