import type { ManifestoProcessData } from "@/lib/manifesto-process";
import {
  SlopistPhaseBand,
  getEdgeKindCounts,
  getStageCounts,
  truncateText,
} from "../SlopistShared";

type SlopistV02ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV02View({ data }: SlopistV02ViewProps) {
  const stageCounts = getStageCounts(data);
  const edgeKinds = getEdgeKindCounts(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v02 · Growth Rings
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          The process behaves like a living trunk: each stage leaves a visible ring, and no ring is
          removed when a later stage appears.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Ring Field
        </p>
        <div className="mt-4 space-y-2">
          {stageCounts.map((stage) => (
            <article
              key={stage.stage}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {stage.label}
                </p>
                <p className="font-display text-[0.625rem] tracking-[0.1em] text-app-accent">
                  {stage.count} nodes
                </p>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {Array.from({ length: stage.count }).map((_, index) => (
                  <span
                    key={`${stage.stage}-${index}`}
                    className="h-2 w-2 rounded-full border border-app-border/70 bg-app-accent/25"
                    aria-hidden="true"
                  />
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Metabolic Edges
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {edgeKinds.map((edge) => (
            <article
              key={edge.kind}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {edge.kind}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">{edge.count} visible links</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Root Nutrients
        </p>
        <p className="mt-3 font-body text-[0.8125rem] text-app-muted">
          {data.phases.research.links.totalUrls} links feed the first ring before any draft exists.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.phases.research.analyses.map((analysis) => (
            <article
              key={analysis.modelId}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-4 py-3"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
                {analysis.model}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {analysis.words} words · {analysis.manualTags.join(" · ")}
              </p>
              <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
                {truncateText(analysis.preview, 160)}
              </p>
            </article>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} />
    </div>
  );
}
