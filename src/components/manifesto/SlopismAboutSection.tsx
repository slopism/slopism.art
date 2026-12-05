import Link from "next/link";
import { DeclareButtons } from "@/components/manifesto/DeclareButtons";
import { TypewriterQuote } from "@/components/manifesto/TypewriterQuote";
import { getManifestoQuotes } from "@/lib/manifesto-quotes";

type SlopismAboutSectionProps = {
  className?: string;
};

export function SlopismAboutSection({ className }: SlopismAboutSectionProps) {
  const quotes = getManifestoQuotes();

  return (
    <section
      aria-label="About Slopism and the manifesto"
      className={[
        "relative z-10 flex flex-col items-center justify-center px-8 pt-20 pb-12",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex w-full max-w-md flex-col items-center text-center">
        <div className="mb-8 h-px w-12 bg-app-border" aria-hidden="true" />

        <p className="mb-8 font-body text-[0.9375rem] leading-relaxed text-app-muted sm:text-[1rem]">
          Slopism treats AI-generated abundance as artistic material. The machine generates. The human shapes and chooses.
        </p>

        <div className="mb-8 w-full">
          <TypewriterQuote
            quotes={quotes}
            className="text-[clamp(0.8125rem,2vw,1.0625rem)] italic text-app-muted font-body"
          />
        </div>

        <Link
          href="/manifesto/"
          className={[
            "inline-flex items-center justify-center rounded-full",
            "font-body font-medium text-app-accent text-[0.8125rem] tracking-[0.02em]",
            "border border-[rgba(212,168,42,0.2)] px-4 py-2",
            "hover:border-[rgba(212,168,42,0.4)] hover:bg-[rgba(212,168,42,0.05)]",
            "transition-colors",
          ].join(" ")}
        >
          Read the Manifesto
        </Link>

        <div className="mt-4 flex flex-col items-center gap-4">
          <p className="font-body text-[0.8125rem] text-app-subtle tracking-[0.01em]">
            Or skip it and declare yourself.
          </p>
          <DeclareButtons />
        </div>
      </div>
    </section>
  );
}
