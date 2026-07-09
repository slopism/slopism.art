import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV05ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV05View({ data }: SlopistV05ViewProps) {
  const urls = data.phases.research.links.urls;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v05 · Research Cantero
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          This view centers the pre-format phases: gathered links, model-specific analysis, draft
          branching, and the constraint architecture that guided growth.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Source Feed
        </p>
        <p className="mt-2 font-body text-[0.75rem] text-app-muted">
          {urls.length} links seeded the field before writing started.
        </p>
        <div className="mt-4 grid gap-2">
          {urls.slice(0, 12).map((entry, index) => (
            <article
              key={`${entry.url}-${index}`}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                source {index + 1}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted break-all">{entry.url}</p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">{truncateText(entry.context, 120)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {data.phases.research.analyses.map((analysis) => {
          const draftEntry = data.phases.drafts.perModel.find((entry) => entry.modelId === analysis.modelId);

          return (
            <article
              key={analysis.modelId}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                {analysis.model}
              </p>
              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                Analysis tags: {analysis.manualTags.join(" · ")}
              </p>
              <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
                {truncateText(analysis.preview, 150)}
              </p>

              {draftEntry && (
                <div className="mt-3 rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Draft branch set
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    3 drafts composed, 1 curated final retained.
                  </p>
                  <div className="mt-2 space-y-1">
                    {draftEntry.drafts.map((draft, index) => (
                      <p key={`${draftEntry.modelId}-${index}`} className="font-body text-[0.75rem] text-app-muted">
                        {index + 1}. {truncateText(draft.openingLine, 90)}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Constraint Scaffold
        </p>
        <p className="mt-2 font-body text-[0.75rem] text-app-muted">
          5 schema proposals narrowed to one shared structure, then all voices were remapped into
          the same section keys for blind comparison.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.phases.format.converted.map((entry) => (
            <article
              key={entry.voice}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {entry.voice} · {entry.model}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {entry.sectionCount} sections · {entry.words} words
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">{truncateText(entry.preview, 90)}</p>
            </article>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} />
    </div>
  );
}
