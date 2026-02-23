import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV15ViewProps = {
  data: ManifestoProcessData;
};

function getSizeTone(sizeKb: number) {
  if (sizeKb >= 150) return "bg-app-accent/16 border-app-accent/35";
  if (sizeKb >= 70) return "bg-app-elevated/85 border-app-border/70";
  return "bg-app-bg/50 border-app-border/60";
}

export function SlopistV15View({ data }: SlopistV15ViewProps) {
  const dirs = [...data.archive.directories].sort((a, b) => b.sizeKb - a.sizeKb);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v15 · Archive Cartography
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          The manifesto process is treated as territory: folder mass, commit tectonics, and file
          traces are rendered as a readable terrain map.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Directory Terrain
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {dirs.map((entry) => (
            <article
              key={entry.name}
              className={`rounded-xl border px-3 py-3 ${getSizeTone(entry.sizeKb)}`}
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {entry.name}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {entry.sizeKb} KB · {entry.fileCount} files
              </p>
              <p className="mt-1 font-body text-[0.6875rem] text-app-subtle">
                {truncateText(entry.absolutePath, 56)}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Recent Layers
          </p>
          <div className="mt-3 space-y-2 max-h-[24rem] overflow-auto pr-1">
            {data.commits.entries.slice(0, 24).map((entry) => (
              <div
                key={`${entry.hash}-${entry.subject}`}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                  {entry.phase} · {entry.date}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {entry.hash} · {truncateText(entry.subject, 80)}
                </p>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Phase-to-Archive Read
          </p>
          <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted">
            The heaviest folder is `voting`, matching `phase-8` as the most labor-dense commit
            cluster. Material thickness tracks decision density.
          </p>
          <div className="mt-4 space-y-2">
            {Object.entries(data.commits.phaseCounts).map(([phase, count]) => (
              <div key={phase} className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {phase}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{count} commits</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
