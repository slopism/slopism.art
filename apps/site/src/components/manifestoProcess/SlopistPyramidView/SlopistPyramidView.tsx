import type { ManifestoProcessData } from "@/lib/manifesto-process";

function toStageLabel(stage: number) {
  const labels = [
    "Research",
    "Drafts",
    "Curated Finals",
    "Schema Proposals",
    "Chosen Schema",
    "Converted",
    "Blind Analysis",
    "Synthesis",
    "Section Candidates",
    "Winning Sections",
    "Assembly",
    "Final Manifesto",
  ];
  return labels[stage] ?? `Stage ${stage}`;
}

type SlopistPyramidViewProps = {
  data: ManifestoProcessData;
};

export function SlopistPyramidView({ data }: SlopistPyramidViewProps) {
  const stageCounts = data.growthGraph.nodes.reduce<Record<number, number>>((acc, node) => {
    acc[node.stage] = (acc[node.stage] ?? 0) + 1;
    return acc;
  }, {});

  const edgeKinds = data.growthGraph.edges.reduce<Record<string, number>>((acc, edge) => {
    acc[edge.kind] = (acc[edge.kind] ?? 0) + 1;
    return acc;
  }, {});

  const edgeKindEntries = Object.entries(edgeKinds).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v01 · Pyramid Stratigraphy
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          One view of the full genealogy: the manifesto apex sits on visible strata of research,
          drafts, conversions, votes, and rejected branches.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <article className="rounded-xl bg-[rgba(10,10,15,0.45)] px-4 py-3">
            <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-subtle uppercase">
              Generated Nodes
            </p>
            <p className="mt-1 font-display text-[0.9375rem] text-app-accent">
              {data.growthGraph.nodes.length}
            </p>
          </article>
          <article className="rounded-xl bg-[rgba(10,10,15,0.45)] px-4 py-3">
            <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-subtle uppercase">
              Visible Edges
            </p>
            <p className="mt-1 font-display text-[0.9375rem] text-app-accent">
              {data.growthGraph.edges.length}
            </p>
          </article>
        </div>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Pyramid Levels
        </p>
        <div className="mt-4 space-y-2">
          {data.pyramid.levels.map((level) => (
            <article
              key={level.key}
              className="rounded-lg bg-[rgba(10,10,15,0.45)] px-4 py-3"
            >
              <p className="font-body text-[0.8125rem] text-app-ink">{level.label}</p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                Produced {level.produced} · Selected {level.selected} · Dead paths{" "}
                {level.discarded}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Phase 1 · Research Memory
        </p>
        <p className="mt-2 font-body text-[0.8125rem] text-app-muted">
          {data.phases.research.links.totalUrls} source links seeded all models before manifesto
          writing.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.phases.research.analyses.map((analysis) => (
            <article
              key={analysis.modelId}
              className="rounded-xl bg-[rgba(10,10,15,0.45)] px-4 py-3"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-ink">
                {analysis.model}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {analysis.words} words
              </p>
              <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
                {analysis.preview}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {analysis.manualTags.map((tag) => (
                  <span
                    key={`${analysis.modelId}-${tag}`}
                    className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-subtle"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Phase 2-3 · Branches and Cuts
        </p>
        <div className="mt-4 space-y-4">
          {data.phases.drafts.perModel.map((entry) => (
            <article
              key={entry.modelId}
              className="rounded-xl bg-[rgba(10,10,15,0.45)] p-4"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-ink">
                {entry.model}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                3 drafts → 1 final · {entry.discarded} dead paths
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {entry.drafts.map((draft, index) => (
                  <div
                    key={`${entry.modelId}-draft-${index + 1}`}
                    className="rounded-lg bg-[rgba(18,18,26,0.65)] px-3 py-2"
                  >
                    <p className="font-display text-[0.625rem] tracking-[0.1em] text-app-subtle uppercase">
                      Draft {index + 1}
                    </p>
                    <p className="mt-1 font-body text-[0.6875rem] text-app-muted">
                      {draft.openingLine}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-lg border border-[rgba(212,168,42,0.22)] bg-[rgba(212,168,42,0.08)] px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] text-app-accent uppercase">
                  Kept Final
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-ink">
                  {entry.final.openingLine}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Schema and Metabolism
        </p>
        <p className="mt-2 font-body text-[0.8125rem] text-app-muted">
          5 schema proposals collapsed into one canonical structure, then all voices were converted
          into that frame for blind analysis and synthesis.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.phases.format.proposals.map((proposal) => (
            <article
              key={proposal.modelId}
              className="rounded-lg bg-[rgba(10,10,15,0.45)] px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] text-app-ink">
                {proposal.model} proposal
              </p>
              <p className="mt-1 font-body text-[0.6875rem] text-app-muted">{proposal.words} words</p>
            </article>
          ))}
        </div>
        <p className="mt-4 font-body text-[0.75rem] text-app-muted">
          Canonical schema sections: {data.phases.format.chosenSchema.sectionKeys.join(", ")}
        </p>
      </section>

      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Growth Graph Rings
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Object.entries(stageCounts).map(([stage, count]) => (
            <article
              key={stage}
              className="rounded-lg bg-[rgba(10,10,15,0.45)] px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] text-app-ink">
                {toStageLabel(Number(stage))}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {count} nodes
              </p>
            </article>
          ))}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {edgeKindEntries.map(([kind, count]) => (
            <p key={kind} className="font-body text-[0.75rem] text-app-muted">
              {kind}: {count}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}
