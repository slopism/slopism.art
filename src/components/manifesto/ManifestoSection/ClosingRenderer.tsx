import { parseClosing } from "./utils";
import { ProseParagraphs } from "./ProseParagraphs";

type ClosingRendererProps = {
  text: string;
};

export function ClosingRenderer({ text }: ClosingRendererProps) {
  const { prose, closing } = parseClosing(text);

  return (
    <>
      <ProseParagraphs text={prose} />

      {/* Centered closing block */}
      <div className="text-center mt-[4rem] mb-[2rem]">
        {closing[0] && (
          <p className="mb-[0.75rem] text-[1.0625rem] leading-[1.65] text-app-ink">
            {closing[0]}
          </p>
        )}
        {closing[1] && (
          <p className="mb-[0.75rem] text-[1.0625rem] leading-[1.65] text-app-ink">
            <strong>{closing[1]}</strong>
          </p>
        )}
        {closing[2] && (
          <p className="font-display font-bold text-[0.8125rem] tracking-[0.06em] text-app-accent mt-[2rem]">
            {closing[2]}
          </p>
        )}
      </div>
    </>
  );
}
