import type { ManifestoProcessData } from "@/lib/manifesto-process";
import {
  SlopistPhaseBand,
  getEdgeKindCounts,
  getPhaseSnapshots,
  getStageCounts,
  getTieCount,
  getVoiceSnapshots,
} from "../SlopistShared";

type SlopistV10ViewProps = {
  data: ManifestoProcessData;
};

function getLayerPolygon(index: number, total: number): string {
  const centerX = 160;
  const topY = 20 + index * 18;
  const bottomY = topY + 16;
  const topWidth = 30 + (total - index) * 12;
  const bottomWidth = topWidth + 16;

  const leftTop = centerX - topWidth;
  const rightTop = centerX + topWidth;
  const leftBottom = centerX - bottomWidth;
  const rightBottom = centerX + bottomWidth;

  return `${leftTop},${topY} ${rightTop},${topY} ${rightBottom},${bottomY} ${leftBottom},${bottomY}`;
}

export function SlopistV10View({ data }: SlopistV10ViewProps) {
  const phases = getPhaseSnapshots(data);
  const stages = getStageCounts(data);
  const edges = getEdgeKindCounts(data);
  const voices = getVoiceSnapshots(data);
  const tieCount = getTieCount(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-accent/30 bg-app-elevated/80 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v10 · Total Atlas Plate
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          One dense surface for the whole organism: roots, branches, votes, dead paths, synthesis,
          and the final face all in a single field.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">nodes</p>
          <p className="mt-1 font-display text-[1.2rem] text-app-accent">{data.growthGraph.nodes.length}</p>
        </article>
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">edges</p>
          <p className="mt-1 font-display text-[1.2rem] text-app-accent">{data.growthGraph.edges.length}</p>
        </article>
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">dead paths</p>
          <p className="mt-1 font-display text-[1.2rem] text-app-accent">{data.pyramid.totals.discarded}</p>
        </article>
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">tie zones</p>
          <p className="mt-1 font-display text-[1.2rem] text-app-accent">{tieCount}</p>
        </article>
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Stratigraphic Pyramid (SVG)
          </p>
          <svg viewBox="0 0 320 250" className="mt-4 w-full text-app-border" role="img" aria-label="Manifesto stratigraphic pyramid">
            {phases.map((phase, index) => {
              const opacity = 0.16 + (phases.length - index) * 0.03;
              return (
                <g key={phase.key}>
                  <polygon
                    points={getLayerPolygon(index, phases.length)}
                    fill="currentColor"
                    fillOpacity={opacity}
                    stroke="currentColor"
                    strokeOpacity="0.8"
                  />
                  <text
                    x="160"
                    y={32 + index * 18}
                    textAnchor="middle"
                    fill="currentColor"
                    className="text-app-ink font-body text-[5px]"
                  >
                    {phase.label} · {phase.selected}/{phase.produced}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="mt-2 font-body text-[0.75rem] text-app-muted">
            Surface = final text. Depth = every step that made it possible.
          </p>
        </article>

        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Live Vectors
          </p>
          <div className="mt-3 space-y-2">
            {edges.slice(0, 8).map((edge) => (
              <div key={edge.kind} className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {edge.kind}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{edge.count} links</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Stage Rings
          </p>
          <div className="mt-3 space-y-2">
            {stages.map((stage) => (
              <div key={stage.stage} className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {stage.label}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{stage.count} nodes</p>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Voice Surface Share
          </p>
          <div className="mt-3 space-y-2">
            {voices.map((voice) => (
              <div key={voice.voice} className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {voice.voice} · {voice.model}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {voice.wins} winning sections · {voice.sourced} source appearances
                </p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <SlopistPhaseBand data={data} />
    </div>
  );
}
