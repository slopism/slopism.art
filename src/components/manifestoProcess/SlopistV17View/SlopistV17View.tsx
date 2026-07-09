import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand } from "../SlopistShared";

type SlopistV17ViewProps = {
  data: ManifestoProcessData;
};

type FlowRow = {
  source: string;
  winner: string;
  count: number;
};

function buildFlowRows(data: ManifestoProcessData): FlowRow[] {
  const counts = data.sectionOrder.reduce<Record<string, number>>((acc, sectionKey) => {
    const section = data.sections[sectionKey];
    const winner = section.selectedSynthesis?.voice;
    if (!winner) return acc;

    section.sourceVoices.forEach((source) => {
      const key = `${source.voice}->${winner}`;
      acc[key] = (acc[key] ?? 0) + 1;
    });

    return acc;
  }, {});

  return Object.entries(counts)
    .map(([key, count]) => {
      const [source, winner] = key.split("->");
      return { source, winner, count };
    })
    .sort((a, b) => b.count - a.count);
}

export function SlopistV17View({ data }: SlopistV17ViewProps) {
  const voices = data.voices.map((voice) => voice.id);
  const flowRows = buildFlowRows(data);
  const yByVoice = Object.fromEntries(voices.map((voice, index) => [voice, 38 + index * 34]));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v17 · Suture Map (SVG)
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Source voices and winning voices are mapped as sutures. The final manifesto is a weave,
          not a single-source monologue.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Source → Winner Flows
        </p>
        <svg viewBox="0 0 520 240" className="mt-4 w-full" role="img" aria-label="Source to winner voice map">
          {voices.map((voice) => (
            <g key={`left-${voice}`} className="text-app-subtle">
              <circle
                cx="60"
                cy={yByVoice[voice]}
                r="7"
                fill="currentColor"
                fillOpacity="0.6"
                stroke="currentColor"
                strokeOpacity="0.9"
              />
              <text
                x="16"
                y={yByVoice[voice] + 3}
                fill="currentColor"
                className="text-app-muted text-[10px] font-body"
              >
                {voice}
              </text>
            </g>
          ))}

          {voices.map((voice) => (
            <g key={`right-${voice}`} className="text-app-accent">
              <circle
                cx="460"
                cy={yByVoice[voice]}
                r="7"
                fill="currentColor"
                fillOpacity="0.35"
                stroke="currentColor"
                strokeOpacity="0.45"
              />
              <text
                x="472"
                y={yByVoice[voice] + 3}
                fill="currentColor"
                className="text-app-muted text-[10px] font-body"
              >
                {voice}
              </text>
            </g>
          ))}

          {flowRows.map((flow, index) => {
            const y1 = yByVoice[flow.source] ?? 40;
            const y2 = yByVoice[flow.winner] ?? 40;
            const controlY = (y1 + y2) / 2;
            const strokeClass = flow.count >= 3 ? "stroke-app-accent/55" : "stroke-app-border/70";
            const width = flow.count + 1;

            return (
              <path
                key={`${flow.source}-${flow.winner}-${index}`}
                d={`M 72 ${y1} C 220 ${controlY}, 300 ${controlY}, 448 ${y2}`}
                className={`${strokeClass} fill-none`}
                strokeWidth={width}
              />
            );
          })}
        </svg>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Flow Ledger
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {flowRows.map((flow) => (
            <article
              key={`${flow.source}-${flow.winner}`}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {flow.source} → {flow.winner}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">{flow.count} section seams</p>
            </article>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
