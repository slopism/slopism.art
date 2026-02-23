import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getEdgeKindCounts, truncateText } from "../SlopistShared";

type SlopistV18ViewProps = {
  data: ManifestoProcessData;
};

function getWinningSectionsByVoice(data: ManifestoProcessData): Record<string, string[]> {
  return data.ballots.reduce<Record<string, string[]>>((acc, ballot) => {
    acc[ballot.winner.voice] = [...(acc[ballot.winner.voice] ?? []), ballot.roman];
    return acc;
  }, {});
}

export function SlopistV18View({ data }: SlopistV18ViewProps) {
  const edgeKinds = getEdgeKindCounts(data);
  const winsByVoice = getWinningSectionsByVoice(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v18 · Ouroboros Wall
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          This reading emphasizes the cycle: every output re-enters the system as context,
          comparison, or constraint in later stages.
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {data.voices.map((voice) => {
          const sections = winsByVoice[voice.id] ?? [];
          const synthesis = data.phases.synthesis.find((item) => item.voice === voice.id);

          return (
            <article
              key={voice.id}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                {voice.id} · {voice.model}
              </p>
              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                converted → analyzed → synthesized → voted → surfaced
              </p>
              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                Winning sections: {sections.length ? sections.join(" · ") : "none"}
              </p>
              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                Synthesis preview: {truncateText(synthesis?.sections[0]?.preview ?? "No synthesis block", 110)}
              </p>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Loop Vocabulary
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {edgeKinds.map((edge) => (
            <span
              key={edge.kind}
              className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-muted"
            >
              {edge.kind}: {edge.count}
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Re-ingestion Evidence
        </p>
        <div className="mt-3 space-y-2">
          {data.ballots.map((ballot) => (
            <article
              key={ballot.section}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {ballot.roman} · {ballot.title}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                candidate set regenerated from synthesis voices, then collapsed by ranked ballots.
              </p>
            </article>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
