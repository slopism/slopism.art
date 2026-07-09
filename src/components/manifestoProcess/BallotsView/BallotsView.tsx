import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { getModelName } from "@/lib/manifesto-process";

function getDecisionTone(decidedBy: string) {
  return decidedBy === "curator" ? "Curator tie-break" : "Ranked vote winner";
}

type BallotsViewProps = {
  data: ManifestoProcessData;
};

export function BallotsView({ data }: BallotsViewProps) {
  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Ballot Mechanics
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          5 models rank 5 anonymous section variants. Scores are 5-4-3-2-1 per ranking slot.
          Highest total wins, except tie zones decided by curator.
        </p>
      </section>

      {data.ballots.map((ballot) => (
        <article key={ballot.section} className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-display text-[0.6875rem] tracking-[0.18em] text-app-accent">
              {ballot.roman}
            </span>
            <h2 className="font-display text-[0.9375rem] tracking-[0.08em] uppercase text-app-ink">
              {ballot.title}
            </h2>
            <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
              {getDecisionTone(ballot.winner.decided_by)}
            </span>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl bg-[rgba(10,10,15,0.45)] p-4">
              <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-subtle uppercase">
                Candidate Scoreboard
              </p>
              <div className="mt-3 space-y-2">
                {ballot.candidates.map((candidate) => (
                  <div
                    key={`${ballot.section}-${candidate.version}`}
                    className="flex items-center justify-between rounded-lg bg-[rgba(18,18,26,0.65)] px-3 py-2"
                  >
                    <div>
                      <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-ink">
                        {candidate.version} · {candidate.voice}
                      </p>
                      <p className="font-body text-[0.75rem] text-app-muted">{candidate.model}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-[0.6875rem] text-app-accent">
                        {candidate.totalPoints} pts
                      </p>
                      <p className="font-body text-[0.6875rem] text-app-subtle">
                        #{candidate.firstPlaceVotes} firsts
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[rgba(10,10,15,0.45)] p-4">
              <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-subtle uppercase">
                Voter Rankings
              </p>
              <div className="mt-3 space-y-2">
                {ballot.votes.map((vote) => (
                  <div
                    key={`${ballot.section}-${vote.model}`}
                    className="rounded-lg bg-[rgba(18,18,26,0.65)] px-3 py-2"
                  >
                    <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-ink uppercase">
                      {getModelName(vote.model)}
                    </p>
                    <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                      {vote.ranking.join(" > ")}
                    </p>
                    <p className="mt-1 font-body text-[0.6875rem] text-app-subtle">
                      Must survive line: {vote.mustSurviveLine}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
