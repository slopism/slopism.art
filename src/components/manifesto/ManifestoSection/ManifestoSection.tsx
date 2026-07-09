import Image from "next/image";
import type { ManifestoSectionData } from "./types";
import { buildAttributionLabel, getWriterModels, getModelIcon } from "./utils";
import { ProseParagraphs } from "./ProseParagraphs";
import { DemandsRenderer } from "./DemandsRenderer";
import { ClosingRenderer } from "./ClosingRenderer";

export type { ManifestoSectionData };

const ROMAN_NUMERALS: Record<string, string> = {
  opening: "I.",
  naming: "II.",
  diagnosis: "III.",
  enemy: "IV.",
  demands: "V.",
  lineage: "VI.",
  politics: "VII.",
  closing: "VIII.",
};

type ManifestoSectionProps = {
  sectionKey: string;
  data: ManifestoSectionData;
};

export function ManifestoSection({ sectionKey, data }: ManifestoSectionProps) {
  const roman = ROMAN_NUMERALS[sectionKey] ?? "";
  const attribution = buildAttributionLabel(data);
  const writers = getWriterModels(data);

  return (
    <section className="mb-[3rem]">
      <span className="block font-display font-bold text-[0.8125rem] text-app-accent tracking-[0.06em] mb-[1.25rem]">
        {roman}
      </span>
      <div className="text-[1.0625rem] leading-[1.65]">
        {sectionKey === "demands" ? (
          <DemandsRenderer text={data.text} />
        ) : sectionKey === "closing" ? (
          <ClosingRenderer text={data.text} />
        ) : (
          <ProseParagraphs text={data.text} />
        )}
      </div>
      {writers.length > 0 && (
        <div className="group relative flex items-center justify-end gap-2 mt-4 cursor-default">
          {writers.map((model) => {
            const icon = getModelIcon(model);
            if (!icon) return null;
            return (
              <Image
                key={model}
                src={icon}
                alt={model}
                width={14}
                height={14}
                title={model}
              />
            );
          })}
          {attribution && (
            <span className="pointer-events-none absolute right-0 bottom-full mb-2 whitespace-nowrap rounded bg-app-elevated px-2.5 py-1 font-body text-[0.6875rem] tracking-[0.04em] text-app-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              {attribution}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
