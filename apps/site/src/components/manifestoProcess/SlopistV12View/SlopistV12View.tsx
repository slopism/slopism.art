import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getPhaseSnapshots } from "../SlopistShared";

type SlopistV12ViewProps = {
  data: ManifestoProcessData;
};

const DEPTH_CLASSES = [
  "[transform:translate3d(0px,0px,0px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-4px,18px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-8px,36px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-12px,54px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-16px,72px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-20px,90px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-24px,108px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-28px,126px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-32px,144px)_rotateX(62deg)]",
  "[transform:translate3d(0px,-36px,162px)_rotateX(62deg)]",
];

const INSET_CLASSES = [
  "inset-x-[0rem]",
  "inset-x-[0.5rem]",
  "inset-x-[1rem]",
  "inset-x-[1.5rem]",
  "inset-x-[2rem]",
  "inset-x-[2.5rem]",
  "inset-x-[3rem]",
  "inset-x-[3.5rem]",
  "inset-x-[4rem]",
  "inset-x-[4.5rem]",
];

export function SlopistV12View({ data }: SlopistV12ViewProps) {
  const phases = getPhaseSnapshots(data);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v12 · Depth Inspector
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Firefox-style depth reading for genealogy: each phase is a DOM layer under the final
          surface, stacked as inspectable depth rather than hidden implementation detail.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Layer Stack
        </p>
        <div className="mt-6 [perspective:1100px]">
          <div className="relative h-[22rem] [transform-style:preserve-3d]">
            {phases.map((phase, index) => (
              <article
                key={phase.key}
                className={`absolute top-20 h-24 rounded-xl border border-app-border/70 bg-app-bg/75 px-3 py-2 ${INSET_CLASSES[index] ?? "inset-x-0"} ${DEPTH_CLASSES[index] ?? DEPTH_CLASSES[0]}`}
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {phase.label}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  {phase.selected}/{phase.produced} kept · {phase.discarded} buried
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Reading Rule
        </p>
        <p className="mt-3 font-body text-[0.8125rem] leading-relaxed text-app-muted">
          Upper layers are more visible to the public, but every layer remains physically present.
          Slopist curation does not flatten depth into a single polished output.
        </p>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
