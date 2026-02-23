import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV13ViewProps = {
  data: ManifestoProcessData;
};

function getVoiceByModel(data: ManifestoProcessData): Record<string, string> {
  return data.voices.reduce<Record<string, string>>((acc, voice) => {
    acc[voice.model] = voice.id;
    return acc;
  }, {});
}

export function SlopistV13View({ data }: SlopistV13ViewProps) {
  const voiceByModel = getVoiceByModel(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v13 · Five Model Diaries
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          One diary per model from research intent to voting outcome, so each voice arc can be read
          as a sustained process instead of a single quote.
        </p>
      </section>

      <section className="space-y-3">
        {data.phases.drafts.perModel.map((entry) => {
          const analysis = data.phases.research.analyses.find((item) => item.modelId === entry.modelId);
          const voice = voiceByModel[entry.model];
          const synthesis = data.phases.synthesis.find((item) => item.voice === voice);
          const ballotWins = data.ballots.filter((ballot) => ballot.winner.voice === voice);

          return (
            <article
              key={entry.modelId}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5"
            >
              <div className="flex flex-wrap items-center gap-3">
                <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                  {entry.model}
                </p>
                <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-muted">
                  {voice}
                </span>
              </div>

              <div className="mt-4 grid gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Research
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {analysis?.manualTags.join(" · ") ?? "No tags"}
                  </p>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Draft Branching
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    3 variants generated. 2 buried.
                  </p>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Curated Final
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {truncateText(entry.final.preview, 120)}
                  </p>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Synthesis Output
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {synthesis?.sections.length ?? 0} section blocks
                  </p>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                  Surface wins
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {ballotWins.length > 0
                    ? ballotWins.map((ballot) => `${ballot.roman} ${ballot.title}`).join(" · ")
                    : "No winning section"}
                </p>
              </div>
            </article>
          );
        })}
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
