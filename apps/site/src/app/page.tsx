import path from "path";
import fs from "fs";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeclareButtons } from "@/components/manifesto/DeclareButtons";
import { TypewriterQuote } from "@/components/manifesto/TypewriterQuote";
import { DeepField } from "@/components/ambient/DeepField";
import {
  HOME_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";
import { LeVinNouveauPanels } from "./le-vin-nouveau/LeVinNouveauPanels";

type ManifestoSection = {
  text: string;
  best_line: string;
  attribution: { model: string; voice: string };
};

type ManifestoData = {
  sections: Record<string, ManifestoSection>;
};

type PageSearchParams = Record<string, string | string[] | undefined>;

type HomePageProps = {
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
  title: `${SITE_NAME} - Official Slopist Manifesto and Living Graph Artwork`,
  description: HOME_DESCRIPTION,
  openGraph: {
    title: `${SITE_NAME} - Official Slopist Manifesto`,
    description: HOME_DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/og.png" }],
  },
  twitter: {
    title: `${SITE_NAME} - Official Slopist Manifesto`,
    description: HOME_DESCRIPTION,
    images: ["/og-s.png"],
  },
  alternates: { canonical: SITE_URL },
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

export default async function HomePage({ searchParams }: HomePageProps) {
  const _resolvedSearchParams = await resolveSearchParams(searchParams);
  const quotes = getManifestoQuotes();

  return (
    <PageShell ambient>
      <DeepField />
      <Header showBack={false}>
        <p className="hidden max-w-[9rem] text-right font-display text-[0.5rem] tracking-[0.1em] uppercase text-app-subtle sm:block md:hidden">
          Come back tomorrow. The graph will be completely different.
        </p>
      </Header>

      <LeVinNouveauPanels />

      <section
        aria-label="SLOPISM official manifesto"
        className="relative z-10 flex flex-col items-center justify-center px-8 py-24"
      >
        <div className="flex w-full max-w-md flex-col items-center">
          <h1 className="sr-only">
            SLOPISM, the official Slopist Manifesto and living graph artwork
          </h1>
          <div className="mb-8 h-px w-12 bg-app-border" aria-hidden="true" />

          <p className="mb-8 text-center font-body text-[0.8125rem] leading-relaxed tracking-[0.01em] text-app-muted">
            slopism.art is the official home of Slopism: the Slopist Manifesto and
            the living graph artwork.
          </p>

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
