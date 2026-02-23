import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, getTieCount } from "../SlopistShared";

type SlopistV19ViewProps = {
  data: ManifestoProcessData;
};

export function SlopistV19View({ data }: SlopistV19ViewProps) {
  const tieCount = getTieCount(data);
  const voteCandidates = data.ballots.reduce((acc, ballot) => acc + ballot.candidates.length, 0);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v19 · Constraint Architecture
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Slopist authorship is visible in constraints: set the frame, let the system grow inside
          it, then curate rather than micro-manufacture each sentence.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">models</p>
          <p className="mt-1 font-display text-[1.1rem] text-app-accent">{data.voices.length}</p>
        </article>
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">drafts</p>
          <p className="mt-1 font-display text-[1.1rem] text-app-accent">{data.phases.drafts.totals.draftVariants}</p>
        </article>
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">vote candidates</p>
          <p className="mt-1 font-display text-[1.1rem] text-app-accent">{voteCandidates}</p>
        </article>
        <article className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4">
          <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">tie breaks</p>
          <p className="mt-1 font-display text-[1.1rem] text-app-accent">{tieCount}</p>
        </article>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Constraint Equations
        </p>
        <div className="mt-4 space-y-2">
          <article className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
            <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
              5 models × 3 drafts = 15 draft branches
            </p>
          </article>
          <article className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
            <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
              15 drafts → 5 curated finals
            </p>
          </article>
          <article className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
            <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
              5 schema proposals → 1 canonical scaffold
            </p>
          </article>
          <article className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2">
            <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-accent">
              40 section candidates → 8 final winners
            </p>
          </article>
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Nurture, Not Manufacture
        </p>
        <p className="mt-3 font-body text-[0.8125rem] leading-relaxed text-app-muted">
          The hand of the curator appears as architecture of constraints and tie-break criteria, not
          hand-writing every line from scratch. The artwork is grown through boundaries.
        </p>
      </section>

      <SlopistPhaseBand data={data} />
    </div>
  );
}
