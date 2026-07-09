import { parseDemands } from "./utils";
import { renderParagraphs } from "./ProseParagraphs";

type DemandsRendererProps = {
  text: string;
};

export function DemandsRenderer({ text }: DemandsRendererProps) {
  const { intro, demands } = parseDemands(text);

  return (
    <>
      <p className="mb-[1.25rem] text-app-ink">{intro}</p>
      {demands.map((demand, i) => (
        <div
          key={i}
          className="mb-[1.75rem] pl-[1.25rem]"
          style={{ borderLeft: "2px solid rgba(212, 168, 42, 0.2)" }}
        >
          <span className="block mb-[0.5rem] font-bold text-app-accent text-[0.9375rem]">
            {demand.title}.
          </span>
          {renderParagraphs(demand.body, "mb-[0.75rem] last:mb-0 text-app-ink")}
        </div>
      ))}
    </>
  );
}
