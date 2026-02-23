import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand, truncateText } from "../SlopistShared";

type SlopistV16ViewProps = {
  data: ManifestoProcessData;
};

type RejectedCandidate = {
  section: string;
  roman: string;
  title: string;
  version: string;
  preview: string;
};

function getRejectedByVoice(data: ManifestoProcessData): Record<string, RejectedCandidate[]> {
  return data.ballots.reduce<Record<string, RejectedCandidate[]>>((acc, ballot) => {
    ballot.candidates
      .filter((candidate) => candidate.version !== ballot.winner.version)
      .forEach((candidate) => {
        acc[candidate.voice] = [
          ...(acc[candidate.voice] ?? []),
          {
            section: ballot.section,
            roman: ballot.roman,
            title: ballot.title,
            version: candidate.version,
            preview: candidate.preview,
          },
        ];
      });

    return acc;
  }, {});
}

export function SlopistV16View({ data }: SlopistV16ViewProps) {
  const rejectedByVoice = getRejectedByVoice(data);
  const voices = data.voices.map((voice) => ({
    id: voice.id,
    model: voice.model,
    rejected: rejectedByVoice[voice.id] ?? [],
  }));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v16 · Rejected Choir
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          The non-winning lines are not debris. They remain audible as a choir of rejected variants
          that contour the final manifesto surface.
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {voices.map((voice) => (
          <article
            key={voice.id}
            className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-4"
          >
            <p className="font-display text-[0.6875rem] tracking-[0.12em] text-app-accent">
              {voice.id} · {voice.model}
            </p>
            <p className="mt-1 font-body text-[0.75rem] text-app-muted">
              Rejected ballot appearances: {voice.rejected.length}
            </p>

            <div className="mt-3 space-y-2 max-h-[20rem] overflow-auto pr-1">
              {voice.rejected.map((entry, index) => (
                <div
                  key={`${voice.id}-${entry.section}-${index}`}
                  className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
                >
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-subtle">
                    {entry.roman} · {entry.version}
                  </p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">{entry.title}</p>
                  <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                    {truncateText(entry.preview, 90)}
                  </p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Draft Burials
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {data.phases.drafts.perModel.map((entry) => (
            <article
              key={entry.modelId}
              className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
            >
              <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                {entry.model}
              </p>
              <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                {entry.discarded} of {entry.reducedFrom} drafts buried after curation.
              </p>
            </article>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
