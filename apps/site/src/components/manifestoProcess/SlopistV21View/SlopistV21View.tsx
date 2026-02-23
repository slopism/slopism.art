import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getEdgeKindCounts, getStageCounts } from "../SlopistShared";

type SlopistV21ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV21View({ data }: SlopistV21ViewProps) {
  const edgeKinds = getEdgeKindCounts(data);
  const stages = getStageCounts(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v21 · Relation Taxonomy
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          A taxonomic reading of relation verbs. The process is treated as grammar: generates,
          curated-into, normalized, voted, assembled, polished.
        </p>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Verb Ledger
          </p>
          <div className="mt-3 space-y-2">
            {edgeKinds.map((edge) => (
              <div key={edge.kind} className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {edge.kind}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{edge.count} occurrences</p>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Stage Topology
          </p>
          <div className="mt-3 space-y-2">
            {stages.map((stage) => (
              <div key={stage.stage} className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {stage.label}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{stage.count} nodes</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Reading Rule
        </p>
        <p className="mt-3 font-body text-[0.8125rem] leading-relaxed text-app-muted">
          Instead of asking which line is best, this lens asks which transformation verbs dominate
          the organism. Slopist curation becomes relation choreography.
        </p>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
