import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getEdgeKindCounts, getVoiceSnapshots } from "../SlopistShared";

type SlopistV09ViewProps = {
  data: ManifestoProcessData;
};

function getCandidatePresenceByVoice(data: ManifestoProcessData): Record<string, number> {
  return data.ballots.reduce<Record<string, number>>((acc, ballot) => {
    ballot.candidates.forEach((candidate) => {
      acc[candidate.voice] = (acc[candidate.voice] ?? 0) + 1;
    });
    return acc;
  }, {});
}

export function SlopistV09View({ data }: SlopistV09ViewProps) {
  const voices = getVoiceSnapshots(data);
  const edgeKinds = getEdgeKindCounts(data);
  const candidatePresence = getCandidatePresenceByVoice(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v09 · Metabolic Loops
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Outputs are re-ingested: each voice passes through conversion, analysis, synthesis,
          section competition, and eventual survival or burial.
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {voices.map((voice) => (
          <article
            key={voice.voice}
            className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
          >
            <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
              {voice.voice} · {voice.model}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                converted
              </span>
              <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                analyzed
              </span>
              <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                synthesized
              </span>
              <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                voted
              </span>
              <span className="rounded-full border border-app-accent/35 bg-app-accent/10 px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
                surfaced
              </span>
            </div>
            <p className="mt-3 font-body text-[0.75rem] text-app-muted">
              Appears in candidate field {candidatePresence[voice.voice] ?? 0} times · wins{" "}
              {voice.wins} sections
            </p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Edge Metabolism
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {edgeKinds.map((edge) => (
            <article
              key={edge.kind}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {edge.kind}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {edge.count} transfer edges
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Ouroboros Sentence
        </p>
        <p className="mt-3 font-body text-[0.8125rem] leading-relaxed text-app-muted">
          Research fed drafts. Drafts were curated. Finals were normalized. Normalized voices read
          each other. Synthesis generated anonymous candidates. Ballots selected winners. Winners
          were assembled, polished, and re-exposed as inputs for interpretation.
        </p>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
