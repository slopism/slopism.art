import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV08ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV08View({ data }: SlopistV08ViewProps) {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v08 · Section Archaeology
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Each manifesto section is shown as a dig site: surface text, buried source voices,
          candidate field, and final vote outcome in one stratified block.
        </p>
      </section>

      <section className="space-y-4">
        {data.sectionOrder.map((sectionKey) => {
          const section = data.sections[sectionKey];
          const ballot = data.ballots.find((entry) => entry.section === sectionKey);

          if (!ballot) return null;

          return (
            <article
              key={section.key}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
                  {section.roman}
                </p>
                <p className="font-display text-[0.8125rem] tracking-[0.08em] uppercase text-app-ink">
                  {section.title}
                </p>
                <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-muted">
                  {section.attribution?.decided_by === "curator" ? "curator tie-break" : "ranked vote"}
                </span>
              </div>

              <div className="mt-4 grid gap-3 lg:grid-cols-3">
                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Surface text
                  </p>
                  <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
                    {truncateText(section.finalText, 220)}
                  </p>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Buried sources
                  </p>
                  <div className="mt-2 space-y-1">
                    {section.sourceVoices.map((voice) => (
                      <p key={`${section.key}-${voice.voice}`} className="font-body text-[0.75rem] text-app-muted">
                        {voice.voice} · {voice.model}
                      </p>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-app-border/60 bg-app-bg/45 p-3">
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    Candidate field
                  </p>
                  <div className="mt-2 space-y-1">
                    {ballot.candidates.map((candidate) => (
                      <p key={`${section.key}-${candidate.version}`} className="font-body text-[0.75rem] text-app-muted">
                        {candidate.version} · {candidate.voice} · {candidate.totalPoints} pts
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
