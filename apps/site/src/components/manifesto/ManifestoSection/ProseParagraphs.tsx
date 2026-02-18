import type { ReactNode } from "react";

/** Render inline markdown: **bold** and *italic* */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    return <span key={i}>{part}</span>;
  });
}

/** Render a block of text (newline-separated paragraphs) as <p> elements. */
export function renderParagraphs(text: string, pClass: string): ReactNode[] {
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((para, i) => (
      <p key={i} className={pClass}>
        {renderInline(para)}
      </p>
    ));
}

type ProseParagraphsProps = {
  text: string;
};

export function ProseParagraphs({ text }: ProseParagraphsProps) {
  return (
    <>
      {renderParagraphs(
        text,
        "mb-[1.25rem] last:mb-0 text-app-ink",
      )}
    </>
  );
}
