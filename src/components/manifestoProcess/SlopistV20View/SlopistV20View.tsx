import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getPhaseSnapshots, truncateText } from "../SlopistShared";

type SlopistV20ViewProps = {
  data: ManifestoProcessData;
};

function getPhaseSample(data: ManifestoProcessData, key: string): string {
  if (key === "research") return data.phases.research.analyses[0]?.preview ?? "No research preview";
  if (key === "drafts") return data.phases.drafts.perModel[0]?.drafts[0]?.preview ?? "No draft preview";
  if (key === "finals") return data.phases.drafts.perModel[0]?.final.preview ?? "No final preview";
  if (key === "schema") return data.phases.format.proposals[0]?.preview ?? "No schema preview";
  if (key === "converted") return data.phases.format.converted[0]?.preview ?? "No conversion preview";
  if (key === "blind-analysis") return data.phases.blindAnalysis[0]?.preview ?? "No analysis preview";
  if (key === "synthesis") return data.phases.synthesis[0]?.sections[0]?.preview ?? "No synthesis preview";
  if (key === "ballots") return data.ballots[0]?.winner.must_survive_line ?? "No ballot preview";
  if (key === "assembly") return data.phases.assembly.raw.preview;
  if (key === "final") return data.phases.assembly.final.preview;
  return "No sample";
}

export function SlopistV20View({ data }: SlopistV20ViewProps) {
  const phases = getPhaseSnapshots(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v20 · Stratigraphic Manuscript
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          A long-form manuscript view of the whole build sequence. Every phase contributes text,
          and the final manifesto is read as compressed sediment, not isolated output.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <div className="relative pl-8">
          <span className="absolute left-3 top-0 h-full w-px bg-app-border" aria-hidden="true" />
          <div className="space-y-4">
            {phases.map((phase) => (
              <article key={phase.key} className="relative rounded-xl border border-app-border/60 bg-app-bg/45 p-4">
                <span
                  className="absolute -left-[2.15rem] top-5 h-3 w-3 rounded-full border border-app-accent/45 bg-app-accent/25"
                  aria-hidden="true"
                />
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
                  {phase.label}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Produced {phase.produced} · Selected {phase.selected} · Buried {phase.discarded}
                </p>
                <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
                  {truncateText(getPhaseSample(data, phase.key), 220)}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
