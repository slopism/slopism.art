import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getVoiceSnapshots, truncateText } from "../SlopistShared";

type SlopistV03ViewProps = {
  data: ManifestoProcessData;
};

function buildWinnersByVoice(data: ManifestoProcessData): Record<string, string[]> {
  return data.sectionOrder.reduce<Record<string, string[]>>((acc, key) => {
    const section = data.sections[key];
    const winner = section.selectedSynthesis?.voice;
    if (!winner) return acc;
    acc[winner] = [...(acc[winner] ?? []), section.roman];
    return acc;
  }, {});
}

export function SlopistV03View({ data }: SlopistV03ViewProps) {
  const voices = getVoiceSnapshots(data);
  const winnersByVoice = buildWinnersByVoice(data);
  const draftsByModel = Object.fromEntries(
    data.phases.drafts.perModel.map((entry) => [entry.model, entry]),
  );

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v03 · Voice Bodies
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Five voices move through the same metabolism: research, branching drafts, curation,
          normalization, synthesis, and ballot survival.
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {voices.map((voice) => {
          const draftEntry = draftsByModel[voice.model];
          const wins = winnersByVoice[voice.voice] ?? [];

          return (
            <article
              key={voice.voice}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                {voice.voice} · {voice.model}
              </p>
              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                Wins {voice.wins} sections · appears as source {voice.sourced} times
              </p>

              <div className="mt-3 rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                  Draft Organ
                </p>
                <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                  3 branches created, 1 curated final kept, 2 buried.
                </p>
                {draftEntry && (
                  <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
                    {truncateText(draftEntry.final.preview, 140)}
                  </p>
                )}
              </div>

              <div className="mt-3 rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                  Section Wins
                </p>
                <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                  {wins.length > 0 ? wins.join(" · ") : "No winning section"}
                </p>
              </div>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Sutures by Section
        </p>
        <div className="mt-4 space-y-2">
          {data.sectionOrder.map((key) => {
            const section = data.sections[key];
            return (
              <article
                key={section.key}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {section.roman} · {section.title}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Winner {section.selectedSynthesis?.voice ?? "Unknown"} from sources{" "}
                  {section.sourceVoices.map((voice) => voice.voice).join(", ")}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
