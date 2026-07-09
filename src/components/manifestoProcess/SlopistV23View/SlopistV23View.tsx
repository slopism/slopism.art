import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand } from "../SlopistShared";

type SlopistV23ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV23View({ data }: SlopistV23ViewProps) {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v23 · Section DNA Strips
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Every section is encoded as a strip: source genome, candidate ladder, winning allele, and
          final surface expression.
        </p>
      </section>

      <section className="space-y-3">
        {data.ballots.map((ballot) => {
          const section = data.sections[ballot.section];
          return (
            <article
              key={ballot.section}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                  {ballot.roman}
                </p>
                <p className="font-display text-[0.8125rem] tracking-[0.08em] uppercase text-app-ink">
                  {ballot.title}
                </p>
              </div>

              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                Sources: {section.sourceVoices.map((voice) => voice.voice).join(" · ")}
              </p>

              <div className="mt-3 grid gap-2 sm:grid-cols-5">
                {ballot.candidates.map((candidate) => {
                  const winner = candidate.version === ballot.winner.version;
                  return (
                    <div
                      key={`${ballot.section}-${candidate.version}`}
                      className={`rounded-xl border px-3 py-2 ${winner ? "border-app-accent/35 bg-app-accent/12" : "border-app-border/60 bg-app-bg/45"}`}
                    >
                      <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                        {candidate.version}
                      </p>
                      <p className="mt-1 font-body text-[0.75rem] text-app-muted">{candidate.voice}</p>
                      <p className="font-body text-[0.75rem] text-app-muted">{candidate.totalPoints} pts</p>
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 font-body text-[0.75rem] text-app-muted">
                Surface: {ballot.winner.version} · {ballot.winner.voice} ({ballot.winner.decided_by})
              </p>
            </article>
          );
        })}
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
