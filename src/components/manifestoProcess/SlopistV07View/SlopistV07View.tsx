import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV07ViewProps = {
  data: ManifestoProcessData;
};

function phaseWeight(count: number) {
  if (count >= 10) return "bg-app-accent/28";
  if (count >= 6) return "bg-app-accent/18";
  if (count >= 3) return "bg-app-elevated/90";
  return "bg-app-bg/65";
}

export function SlopistV07View({ data }: SlopistV07ViewProps) {
  const phases = Object.entries(data.commits.phaseCounts).sort((a, b) => b[1] - a[1]);
  const archiveSorted = [...data.archive.directories].sort((a, b) => b.sizeKb - a.sizeKb);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v07 · Commit Tectonics
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Process geology is explicit: commits are sediment layers, archive folders are mass blocks,
          and chronology stays legible instead of hidden under a polished final artifact.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Phase Sediment
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {phases.map(([phase, count]) => (
            <article
              key={phase}
              className={`rounded-xl border border-app-border/60 px-3 py-2 ${phaseWeight(count)}`}
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {phase}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">{count} commits</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Archive Mass
          </p>
          <div className="mt-3 space-y-2">
            {archiveSorted.map((entry) => (
              <div
                key={entry.name}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {entry.name}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {entry.sizeKb} KB · {entry.fileCount} files
                </p>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-5">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Chronological Cuts
          </p>
          <div className="mt-3 space-y-2 max-h-[24rem] overflow-auto pr-1">
            {data.commits.entries.map((entry) => (
              <div
                key={`${entry.hash}-${entry.subject}`}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                  {entry.date} · {entry.phase}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {entry.hash} · {truncateText(entry.subject, 90)}
                </p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
