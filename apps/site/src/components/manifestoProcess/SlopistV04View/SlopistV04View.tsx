import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getPhaseSnapshots, truncateText } from "../SlopistShared";

type SlopistV04ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV04View({ data }: SlopistV04ViewProps) {
  const deadPhases = getPhaseSnapshots(data).filter((phase) => phase.discarded > 0);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v04 · Dead Paths Archive
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Discarded material stays on display. The shape of taste is visible as a map of what
          survived and what was rejected.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Burial Counts
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {deadPhases.map((phase) => (
            <article
              key={phase.key}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {phase.label}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                Buried {phase.discarded} of {phase.produced}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Draft Branch Graveyard
        </p>
        <div className="mt-4 space-y-3">
          {data.phases.drafts.perModel.map((entry) => (
            <article
              key={entry.modelId}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 p-4"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
                {entry.model}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {entry.reducedFrom} variants produced, {entry.reducedTo} kept, {entry.discarded} buried.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {entry.drafts.map((draft, index) => (
                  <div
                    key={`${entry.modelId}-draft-${index + 1}`}
                    className="rounded-lg border border-app-border/60 bg-app-elevated/65 p-2"
                  >
                    <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                      Variant {index + 1}
                    </p>
                    <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                      {truncateText(draft.openingLine, 90)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-lg border border-app-accent/35 bg-app-accent/10 p-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
                  Curated survivor
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-ink">
                  {truncateText(entry.final.openingLine, 120)}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Ballot Losers, Still Visible
        </p>
        <div className="mt-4 space-y-2">
          {data.ballots.map((ballot) => {
            const losers = ballot.candidates.filter(
              (candidate) => candidate.version !== ballot.winner.version,
            );

            return (
              <article
                key={ballot.section}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-3"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {ballot.roman} · {ballot.title}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Winner {ballot.winner.version} ({ballot.winner.voice})
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Buried candidates: {losers.map((candidate) => `${candidate.version}:${candidate.voice}`).join(" · ")}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <SlopistPhaseBand data={data} />
    </div>
  );
}
