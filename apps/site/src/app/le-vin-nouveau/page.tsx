import path from "path";
import fs from "fs";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeclareButtons } from "@/components/manifesto/DeclareButtons";
// import { AgentOnboarding } from "@/components/agents/AgentOnboarding";
import { TypewriterQuote } from "@/components/manifesto/TypewriterQuote";
import { DeepField } from "@/components/ambient/DeepField";
import { LeVinNouveauPanels } from "./LeVinNouveauPanels";

type ManifestoSection = {
  text: string;
  best_line: string;
  attribution: { model: string; voice: string };
};

type ManifestoData = {
  sections: Record<string, ManifestoSection>;
};

type PageSearchParams = Record<string, string | string[] | undefined>;

type LeVinNouveauPageProps = {
  searchParams?: PageSearchParams | Promise<PageSearchParams>;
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
  return quotes;
}

export const metadata = {
  title: "The Art of the Unintended Sentence",
  robots: "noindex, nofollow",
};

async function resolveSearchParams(
  searchParams?: PageSearchParams | Promise<PageSearchParams>,
): Promise<PageSearchParams> {
  if (!searchParams) return {};
  if (typeof (searchParams as Promise<PageSearchParams>).then === "function") {
    return await searchParams;
  }
  return searchParams;
}

function isDebugEnabled(value: string | string[] | undefined): boolean {
  if (Array.isArray(value)) return value.includes("true");
  return value === "true";
}

export default async function LeVinNouveauPage(
  { searchParams }: LeVinNouveauPageProps,
) {
  const resolvedSearchParams = await resolveSearchParams(searchParams);
  const debugEnabled = isDebugEnabled(resolvedSearchParams.debug);
  const quotes = getManifestoQuotes();

  return (
    <PageShell ambient>
      <DeepField />
      <Header showBack={false}>
        <p className="max-w-[13rem] text-right font-display text-[0.5rem] tracking-[0.1em] uppercase text-app-subtle md:hidden">
          Come back tomorrow. The graph will be completely different.
        </p>
      </Header>

      {/* Graph + Chain viewer — 100vh split */}
      <LeVinNouveauPanels debugEnabled={debugEnabled} />

      {/* Manifesto quotes + read link */}
      <section
        aria-label="The manifesto"
        className="relative z-10 flex flex-col items-center justify-center px-8 py-24"
      >
        <div className="flex flex-col items-center max-w-md w-full">
          <div className="w-12 h-px bg-app-border mb-8" aria-hidden="true" />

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

      {/*
      <section
        aria-label="Agent onboarding"
        className="relative z-10 flex flex-col items-center justify-center px-8 py-24"
      >
        <div className="mx-auto max-w-2xl w-full">
          <h2 className="font-display text-sm tracking-[0.25em] uppercase text-app-ink mb-8">
            Make your agent join the movement
          </h2>
          <AgentOnboarding />
        </div>
      </section>
      */}

      <Footer className="relative z-10" />
    </PageShell>
  );
}
