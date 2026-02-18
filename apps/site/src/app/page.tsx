import path from "path";
import fs from "fs";
import { TypewriterQuote } from "@/components/manifesto/TypewriterQuote";
import { DeclareButtons } from "@/components/manifesto/DeclareButtons";
import { SocialIcons } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { ViewportSection } from "@/layout/ViewportSection";

type ManifestoSection = {
  text: string;
  best_line: string;
  attribution: { model: string; voice: string };
};

type ManifestoData = {
  sections: Record<string, ManifestoSection>;
};

function getManifestoQuotes(): { text: string; model: string }[] {
  const manifestoPath = path.join(process.cwd(), "..", "..", "MANIFESTO.json");
  const raw = fs.readFileSync(manifestoPath, "utf-8");
  const data = JSON.parse(raw) as ManifestoData;
  const quotes = Object.values(data.sections).flatMap((s) => {
    const model = s.attribution.model;
    return s.text
      .split(/\n\n+/)
      .flatMap((p) => p.split(/(?<=[.!?])\s+/))
      .map((sentence) => sentence.replace(/\*\*/g, "").replace(/\n/g, " ").trim())
      .filter((sentence) => sentence.length > 20 && sentence.length < 120 && !sentence.endsWith(":"))
      .map((sentence) => ({ text: sentence, model }));
  });
  // Fisher-Yates shuffle
  for (let i = quotes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [quotes[i], quotes[j]] = [quotes[j], quotes[i]];
  }
  return quotes;
}

export default function HomePage() {
  const quotes = getManifestoQuotes();

  return (
    <PageShell ambient>
      <ViewportSection label="Slopism">
        <div className="fade-up flex flex-col items-center">
          {/* Big gold "S" logo mark */}
          <div
            className="logo-mark font-display font-bold text-app-accent mb-4 leading-none tracking-[0.02em] text-[clamp(4rem,12vw,8rem)]"
            aria-hidden="true"
          >
            S
          </div>

          {/* Brand name */}
          <h1 className="font-display font-bold text-app-ink mb-2 tracking-[0.15em] text-[clamp(1.25rem,3vw,1.75rem)]">
            SLOPISM
          </h1>

          {/* Tagline */}
          <p className="font-body text-app-muted mb-8 tracking-[0.02em] text-center text-[clamp(0.8125rem,2vw,1.0625rem)]">
            The Art of the Unintended Sentence
          </p>

          {/* Divider */}
          <div className="w-12 h-px bg-app-border mb-6" aria-hidden="true" />

          {/* Cycling manifesto quote — replaces "Platform Coming Soon" */}
          <div className="mb-6 max-w-md w-full">
            <TypewriterQuote
              quotes={quotes}
              className="text-[clamp(0.8125rem,2vw,1.0625rem)] italic text-app-muted font-body"
            />
          </div>

          {/* Read the Manifesto pill link */}
          <a
            href="/manifesto"
            className={[
              "inline-flex items-center justify-center rounded-full mb-4",
              "font-body font-medium text-app-accent text-[0.8125rem] tracking-[0.02em]",
              "border border-[rgba(212,168,42,0.2)] px-4 py-2",
              "hover:border-[rgba(212,168,42,0.4)] hover:bg-[rgba(212,168,42,0.05)]",
              "transition-colors",
            ].join(" ")}
          >
            Read the Manifesto
          </a>

          {/* Declare section */}
          <div className="flex flex-col items-center gap-4 mb-8">
            <p className="font-body text-[0.8125rem] text-app-subtle tracking-[0.01em]">
              Or skip it and declare yourself.
            </p>
            <DeclareButtons />
          </div>

          {/* Social icons */}
          <SocialIcons />

          {/* Credit */}
          <p className="mt-6 font-display text-[0.6875rem] tracking-[0.06em] text-app-subtle">
            SLOPISM &middot; 2026
          </p>
        </div>
      </ViewportSection>
    </PageShell>
  );
}
