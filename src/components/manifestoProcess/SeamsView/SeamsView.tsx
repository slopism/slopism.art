import type { ManifestoProcessData } from "@/lib/manifesto-process";

type VoiceStat = {
  voice: string;
  model: string;
  wins: number;
  sourceAppearances: number;
};

function buildVoiceStats(data: ManifestoProcessData): VoiceStat[] {
  const modelByVoice = Object.fromEntries(
    data.voices.map((voice) => [voice.id, voice.model]),
  );

  return Object.entries(data.stats.winningSectionsByVoice)
    .map(([voice, wins]) => ({
      voice,
      model: modelByVoice[voice] ?? voice,
      wins,
      sourceAppearances: data.stats.sourceAppearancesByVoice[voice] ?? 0,
    }))
    .sort((a, b) => b.wins - a.wins || b.sourceAppearances - a.sourceAppearances);
}

function summarizeSourceVoices(voices: { voice: string; model: string }[]) {
  if (voices.length === 0) return "No source voices";
  return voices.map((voice) => `${voice.voice} (${voice.model})`).join(" · ");
}

function getDecisionLabel(decidedBy: string) {
  return decidedBy === "curator" ? "Curator tie-break" : "Ranked vote";
}

type SeamsViewProps = {
  data: ManifestoProcessData;
};

export function SeamsView({ data }: SeamsViewProps) {
  const voiceStats = buildVoiceStats(data);

  return (
    <div className="space-y-12">
      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Winner Pressure
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {voiceStats.map((voice) => (
            <article
              key={voice.voice}
              className="rounded-xl bg-[rgba(10,10,15,0.48)] px-4 py-3"
            >
              <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                {voice.voice}
              </p>
              <p className="mt-1 font-body text-[0.875rem] text-app-ink">{voice.model}</p>
              <p className="mt-2 font-body text-[0.75rem] text-app-muted">
                Sections won: {voice.wins}
              </p>
              <p className="font-body text-[0.75rem] text-app-muted">
                Appears as source: {voice.sourceAppearances}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section>
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Section Seams
        </p>
        <div className="mt-4 space-y-6">
          {data.sectionOrder.map((sectionKey) => {
            const section = data.sections[sectionKey];
            const winner = section.selectedSynthesis;
            const bestLine = section.bestLine;
            const finalPreview =
              section.finalText.length > 260
                ? `${section.finalText.slice(0, 259)}…`
                : section.finalText;

            return (
              <article
                key={section.key}
                className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="font-display text-[0.6875rem] tracking-[0.18em] text-app-accent">
                    {section.roman}
                  </span>
                  <h2 className="font-display text-[0.9375rem] tracking-[0.08em] text-app-ink uppercase">
                    {section.title}
                  </h2>
                  <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
                    {getDecisionLabel(section.attribution?.decided_by ?? "vote")}
                  </span>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl bg-[rgba(10,10,15,0.45)] p-4">
                    <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-subtle uppercase">
                      Final Surface
                    </p>
                    <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-ink whitespace-pre-wrap">
                      {finalPreview}
                    </p>
                    {bestLine && (
                      <p className="mt-3 font-body text-[0.75rem] italic text-app-muted">
                        “{bestLine}”
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[rgba(10,10,15,0.45)] p-4">
                    <p className="font-display text-[0.625rem] tracking-[0.12em] text-app-subtle uppercase">
                      Genealogy
                    </p>
                    <p className="mt-3 font-body text-[0.8125rem] text-app-muted leading-relaxed">
                      Winning synthesis: {winner?.voice ?? "Unknown"} ({winner?.model ?? "Unknown"})
                    </p>
                    <p className="mt-2 font-body text-[0.8125rem] text-app-muted leading-relaxed">
                      Source voices: {summarizeSourceVoices(section.sourceVoices)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {section.sourceVoices.map((source) => (
                        <span
                          key={`${section.key}-${source.voice}`}
                          className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted"
                        >
                          {source.voice}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
