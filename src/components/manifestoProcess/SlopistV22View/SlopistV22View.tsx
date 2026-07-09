import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV22ViewProps = {
  data: ManifestoProcessData;
};

function getOrbitPoint(index: number, total: number, radius: number, center: number) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return {
    x: center + Math.cos(angle) * radius,
    y: center + Math.sin(angle) * radius,
  };
}

export function SlopistV22View({ data }: SlopistV22ViewProps) {
  const urls = data.phases.research.links.urls.slice(0, 16);
  const models = data.phases.research.analyses;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v22 · Research Constellation (SVG)
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          The manifesto starts as a sky of references. This view turns sources and model analyses
          into a constellation before any drafting begins.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Source Orbit
        </p>
        <svg viewBox="0 0 360 360" className="mt-4 w-full" role="img" aria-label="Research source constellation">
          <circle cx="180" cy="180" r="118" className="stroke-app-border/70 fill-none" />
          <circle cx="180" cy="180" r="72" className="stroke-app-border/40 fill-none" />

          {models.map((model, index) => {
            const point = getOrbitPoint(index, models.length, 72, 180);
            return (
              <g key={model.modelId} className="text-app-accent">
                <circle
                  cx={point.x}
                  cy={point.y}
                  r="7"
                  fill="currentColor"
                  fillOpacity="0.35"
                  stroke="currentColor"
                  strokeOpacity="0.5"
                />
                <text x={point.x + 10} y={point.y + 3} fill="currentColor" className="text-[9px] font-body">
                  {model.model}
                </text>
              </g>
            );
          })}

          {urls.map((entry, index) => {
            const point = getOrbitPoint(index, urls.length, 118, 180);
            const target = getOrbitPoint(index % models.length, models.length, 72, 180);
            return (
              <g key={`${entry.url}-${index}`}>
                <line
                  x1={point.x}
                  y1={point.y}
                  x2={target.x}
                  y2={target.y}
                  className="stroke-app-border/45"
                  strokeWidth="1"
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r="4"
                  fill="currentColor"
                  className="text-app-subtle"
                  fillOpacity="0.7"
                />
              </g>
            );
          })}
        </svg>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {models.map((analysis) => (
          <article
            key={analysis.modelId}
            className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
          >
            <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
              {analysis.model}
            </p>
            <p className="mt-1 font-body text-[0.75rem] text-app-muted">
              {analysis.manualTags.join(" · ")}
            </p>
            <p className="mt-2 font-body text-[0.75rem] text-app-muted">
              {truncateText(analysis.preview, 150)}
            </p>
          </article>
        ))}
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
