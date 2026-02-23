import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getTieCount, truncateText } from "../SlopistShared";

type SlopistV06ViewProps = {
  data: ManifestoProcessData;
};

function getToneClass(value: number) {
  if (value >= 32) return "bg-app-accent/24 text-app-accent border-app-accent/35";
  if (value >= 26) return "bg-app-accent/16 text-app-ink border-app-accent/25";
  if (value >= 20) return "bg-app-elevated/80 text-app-muted border-app-border/70";
  return "bg-app-bg/50 text-app-subtle border-app-border/60";
}

export function SlopistV06View({ data }: SlopistV06ViewProps) {
  const models = Object.keys(data.stats.voterAffinity);
  const voices = data.voices.map((voice) => voice.id);
  const tieCount = getTieCount(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v06 · Ballot Pressure Field
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Every vote remains inspectable: rank slots, aggregate pressure by voter, and tie zones where
          curator intervention decided the surviving line.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6 overflow-x-auto">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Voter Affinity Matrix
        </p>
        <table className="mt-4 min-w-full border-separate border-spacing-2">
          <thead>
            <tr>
              <th className="text-left font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                voter
              </th>
              {voices.map((voice) => (
                <th
                  key={`head-${voice}`}
                  className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle"
                >
                  {voice}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((model) => (
              <tr key={model}>
                <td className="pr-2 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {model}
                </td>
                {voices.map((voice) => {
                  const score = data.stats.voterAffinity[model]?.[voice] ?? 0;
                  return (
                    <td key={`${model}-${voice}`}>
                      <div
                        className={`rounded-lg border px-3 py-2 text-center font-display text-[0.6875rem] tracking-[0.08em] ${getToneClass(score)}`}
                      >
                        {score}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Tie Zones
          </p>
          <p className="mt-2 font-body text-[0.75rem] text-app-muted">
            {tieCount} sections required curator tie-break.
          </p>
          <div className="mt-3 space-y-2">
            {data.ballots
              .filter((ballot) => ballot.winner.decided_by === "curator")
              .map((ballot) => (
                <div
                  key={ballot.section}
                  className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
                >
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                    {ballot.roman} · {ballot.title}
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {ballot.winner.version} tied with {ballot.winner.tied_with?.version}
                  </p>
                </div>
              ))}
          </div>
        </article>

        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Must-Survive Lines
          </p>
          <div className="mt-3 space-y-2">
            {data.ballots.map((ballot) => (
              <div
                key={`${ballot.section}-survive`}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {ballot.roman} · winner {ballot.winner.version}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {truncateText(ballot.winner.must_survive_line, 120)}
                </p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
