import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV14ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV14View({ data }: SlopistV14ViewProps) {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v14 · Ballot Theater
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          The full ranking choreography stays exposed: each model&apos;s ordering, best/worst
          arguments, must-survive line, and tie-break mechanics.
        </p>
      </section>

      <section className="space-y-4">
        {data.ballots.map((ballot) => {
          const section = data.sections[ballot.section];

          return (
            <article
              key={ballot.section}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                  {ballot.roman}
                </p>
                <p className="font-display text-[0.8125rem] tracking-[0.08em] uppercase text-app-ink">
                  {ballot.title}
                </p>
                <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-muted">
                  {ballot.winner.decided_by === "curator" ? "tie-break" : "ranked winner"}
                </span>
              </div>

              <div className="mt-4 grid gap-3 lg:grid-cols-3">
                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Source bed
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {section.sourceVoices.map((voice) => `${voice.voice} (${voice.model})`).join(" · ")}
                  </p>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Winning candidate
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {ballot.winner.version} · {ballot.winner.voice} · {ballot.winner.points} points
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {truncateText(ballot.winner.must_survive_line, 110)}
                  </p>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Final section surface
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {truncateText(ballot.finalSectionText, 120)}
                  </p>
                </div>
              </div>

              <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                {ballot.votes.map((vote) => (
                  <div
                    key={`${ballot.section}-${vote.model}`}
                    className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3"
                  >
                    <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                      {vote.model}
                    </p>
                    <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                      ranking: {vote.ranking.join(" > ")}
                    </p>
                    <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                      best: {vote.best.version} · {truncateText(vote.best.why, 70)}
                    </p>
                    <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                      worst: {vote.worst.version} · {truncateText(vote.worst.why, 70)}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
