import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getPhaseSnapshots } from "../SlopistShared";

type SlopistV11ViewProps = {
  data: ManifestoProcessData;
};

const LAYER_CLASSES = [
  "translate-y-0",
  "-translate-y-1",
  "-translate-y-2",
  "-translate-y-3",
  "-translate-y-4",
  "-translate-y-5",
  "-translate-y-6",
  "-translate-y-7",
  "-translate-y-8",
  "-translate-y-9",
  "-translate-y-10",
  "-translate-y-11",
];

function getLayerCount(value: number, max: number) {
  if (max === 0) return 0;
  return Math.max(1, Math.min(12, Math.round((value / max) * 12)));
}

export function SlopistV11View({ data }: SlopistV11ViewProps) {
  const phases = getPhaseSnapshots(data);
  const maxProduced = Math.max(...phases.map((phase) => phase.produced));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v11 · Voxel Strata
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Vox-style massing study: each phase becomes a stack volume where generated matter, kept
          matter, and buried matter are all visible at once.
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {phases.map((phase) => {
          const producedLayers = getLayerCount(phase.produced, maxProduced);
          const selectedLayers = getLayerCount(phase.selected, maxProduced);

          return (
            <article
              key={phase.key}
              className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {phase.label}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {phase.produced} generated · {phase.selected} kept · {phase.discarded} buried
              </p>

              <div className="mt-4 flex items-end gap-6">
                <div className="relative h-16 w-12 [transform:skewY(-18deg)]">
                  {LAYER_CLASSES.slice(0, producedLayers).map((layerClass, index) => (
                    <span
                      key={`${phase.key}-gen-${index}`}
                      className={`absolute bottom-0 left-0 h-3 w-9 rounded-sm border border-app-border/70 bg-app-subtle/35 ${layerClass}`}
                    />
                  ))}
                </div>
                <div className="relative h-16 w-12 [transform:skewY(-18deg)]">
                  {LAYER_CLASSES.slice(0, selectedLayers).map((layerClass, index) => (
                    <span
                      key={`${phase.key}-sel-${index}`}
                      className={`absolute bottom-0 left-0 h-3 w-9 rounded-sm border border-app-accent/30 bg-app-accent/28 ${layerClass}`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-3 flex gap-4">
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">mass</p>
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">survival</p>
              </div>
            </article>
          );
        })}
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
