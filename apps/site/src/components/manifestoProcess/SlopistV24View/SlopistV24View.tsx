import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getPhaseSnapshots } from "../SlopistShared";

type SlopistV24ViewProps = {
  data: ManifestoProcessData;
};

function pointOnCircle(index: number, total: number, radius: number, center: number) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return {
    x: center + Math.cos(angle) * radius,
    y: center + Math.sin(angle) * radius,
  };
}

export function SlopistV24View({ data }: SlopistV24ViewProps) {
  const phases = getPhaseSnapshots(data);
  const maxProduced = Math.max(...phases.map((phase) => phase.produced));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v24 · Manifesto Crystal (SVG)
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          A radial crystal of the whole pipeline. Each phase becomes a facet whose size reflects
          generated mass, with survival encoded toward the center.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <svg viewBox="0 0 360 360" className="w-full" role="img" aria-label="Manifesto crystal">
          <circle cx="180" cy="180" r="120" className="stroke-app-border/45 fill-none" />
          <circle cx="180" cy="180" r="80" className="stroke-app-border/30 fill-none" />

          {phases.map((phase, index) => {
            const outer = 60 + Math.round((phase.produced / maxProduced) * 80);
            const inner = 24 + Math.round((phase.selected / Math.max(1, phase.produced)) * 36);
            const a = pointOnCircle(index, phases.length, outer, 180);
            const b = pointOnCircle((index + 0.5) % phases.length, phases.length, inner, 180);
            const c = pointOnCircle((index + 1) % phases.length, phases.length, outer, 180);

            return (
              <g key={phase.key} className="text-app-accent">
                <polygon
                  points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} 180,180`}
                  fill="currentColor"
                  fillOpacity="0.14"
                  stroke="currentColor"
                  strokeOpacity="0.38"
                />
                <text
                  x={a.x}
                  y={a.y}
                  fill="currentColor"
                  className="text-[8px] font-body"
                  textAnchor="middle"
                >
                  {phase.key}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Facet Ledger
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {phases.map((phase) => (
            <article
              key={phase.key}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {phase.label}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {phase.produced} generated · {phase.selected} kept · {phase.discarded} buried
              </p>
            </article>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
