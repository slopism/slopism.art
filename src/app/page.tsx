import path from "path";
import fs from "fs";
import { Suspense } from "react";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeclareButtons } from "@/components/manifesto/DeclareButtons";
import { TypewriterQuote } from "@/components/manifesto/TypewriterQuote";
import { DeepField } from "@/components/ambient/DeepField";
import { LeVinNouveauPanels } from "./le-vin-nouveau/LeVinNouveauPanels";

type ManifestoSection = {
  text: string;
  best_line: string;
  attribution: { model: string; voice: string };
};

type ManifestoData = {
  sections: Record<string, ManifestoSection>;
};

function getManifestoQuotes(): { text: string; model: string }[] {
  const manifestoPath = path.join(process.cwd(), "MANIFESTO.json");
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
  return quotes;
}

export const metadata = {
  title: "The Art of the Unintended Sentence",
};

export default function HomePage() {
  const quotes = getManifestoQuotes();

  return (
    <PageShell ambient>
      <DeepField />
      <Header showBack={false} />

      <Suspense fallback={null}>
        <LeVinNouveauPanels />
      </Suspense>

      <section
        aria-label="The manifesto"
        className="relative z-10 flex flex-col items-center justify-center px-8 py-24"
      >
        <div className="flex w-full max-w-md flex-col items-center">
          <div className="mb-8 h-px w-12 bg-app-border" aria-hidden="true" />

          <div className="mb-8 w-full">
            <TypewriterQuote
              quotes={quotes}
              className="text-[clamp(0.8125rem,2vw,1.0625rem)] italic text-app-muted font-body"
            />
          </div>

          <a
            href="/manifesto"
            className={[
              "inline-flex items-center justify-center rounded-full",
              "font-body font-medium text-app-accent text-[0.8125rem] tracking-[0.02em]",
              "border border-[rgba(212,168,42,0.2)] px-4 py-2",
              "hover:border-[rgba(212,168,42,0.4)] hover:bg-[rgba(212,168,42,0.05)]",
              "transition-colors",
            ].join(" ")}
          >
            Read the Manifesto
          </a>

          <div className="mt-4 flex flex-col items-center gap-4">
            <p className="font-body text-[0.8125rem] text-app-subtle tracking-[0.01em]">
              Or skip it and declare yourself.
            </p>
            <DeclareButtons />
          </div>
        </div>
      </section>

      <Footer className="relative z-10" />
    </PageShell>
  );
}
