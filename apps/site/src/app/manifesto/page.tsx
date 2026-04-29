import path from "path";
import fs from "fs";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { ProseContainer } from "@/layout/ProseContainer";
import { ManifestoSection } from "@/components/manifesto/ManifestoSection";
import { DeclareButtons } from "@/components/manifesto/DeclareButtons";
import type { ManifestoSectionData } from "@/components/manifesto/ManifestoSection";
import { withReferal } from "@/lib/links";
import {
  buildManifestoJsonLd,
  MANIFESTO_DATE,
  MANIFESTO_DESCRIPTION,
  MANIFESTO_URL,
  MOVEMENT_DISAMBIGUATION,
  SITE_NAME,
} from "@/lib/seo";

type ManifestoJson = {
  meta: { title: string; author: string; date: string; generation_disclosure: string };
  sections: Record<string, ManifestoSectionData>;
};

function loadManifesto(): ManifestoJson {
  const manifestoPath = path.join(process.cwd(), "..", "..", "MANIFESTO.json");
  const raw = fs.readFileSync(manifestoPath, "utf-8");
  return JSON.parse(raw) as ManifestoJson;
}

export const metadata = {
  title: `The Official Slopist Manifesto`,
  description: MANIFESTO_DESCRIPTION,
  authors: [
    { name: SITE_NAME, url: "https://slopism.art" },
  ],
  openGraph: {
    type: "article" as const,
    title: "The Official Slopist Manifesto",
    description: MANIFESTO_DESCRIPTION,
    url: MANIFESTO_URL,
    images: [{ url: "/og-manifesto.png" }],
    publishedTime: "2026-02-16T00:00:00Z",
    authors: [SITE_NAME],
  },
  twitter: {
    title: "The Official Slopist Manifesto",
    description: MANIFESTO_DESCRIPTION,
    images: ["/og-s.png"],
  },
  alternates: { canonical: MANIFESTO_URL },
};

const SECTION_ORDER = [
  "opening",
  "naming",
  "diagnosis",
  "enemy",
  "demands",
  "lineage",
  "politics",
  "closing",
];

export default function ManifestoPage() {
  const manifesto = loadManifesto();
  const sections = manifesto.sections;

  return (
    <PageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(buildManifestoJsonLd()),
        }}
      />
      <Header showManifestoLink={false} />

      {/* Article */}
      <ProseContainer as="article" className="pt-32 pb-16 fade-up">
        <h1 className="font-display font-bold text-center text-app-ink tracking-[0.1em] mb-[3rem] text-[clamp(1.5rem,4vw,2rem)] leading-tight">
          THE SLOPIST MANIFESTO
        </h1>
        <p className="mx-auto mb-[3rem] max-w-[30rem] text-center font-body text-[0.875rem] leading-relaxed tracking-[0.01em] text-app-muted">
          The official manifesto of Slopism, published at slopism.art on{" "}
          {MANIFESTO_DATE}. The machine generates. The human chooses.
        </p>
        <p className="mx-auto mb-[3rem] max-w-[32rem] text-center font-body text-[0.8125rem] leading-relaxed tracking-[0.01em] text-app-subtle">
          {MOVEMENT_DISAMBIGUATION}
        </p>

        {/* Sections I–VIII */}
        {SECTION_ORDER.map((key) => {
          const data = sections[key];
          if (!data) return null;
          return <ManifestoSection key={key} sectionKey={key} data={data} />;
        })}

        {/* Divider */}
        <div
          className="mx-auto my-[3rem] bg-app-border w-12 h-px"
          aria-hidden="true"
        />
      </ProseContainer>

      {/* Declare section — outside article */}
      <ProseContainer className="text-center pb-12">
        <p className="font-body text-[0.9375rem] tracking-[0.01em] text-app-muted mb-6">
          The manifesto is live. The movement is open.
        </p>
        <DeclareButtons />
      </ProseContainer>

      <Footer>
        <a
          href={withReferal("https://github.com/slopism/manifesto")}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-body text-[0.8125rem] font-medium tracking-[0.02em] text-app-muted hover:text-app-accent transition-colors mb-10"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
            <path d="M12 1.27a11 11 0 00-3.48 21.46c.55.09.73-.28.73-.55v-1.84c-3.03.64-3.67-1.46-3.67-1.46-.55-1.29-1.28-1.65-1.28-1.65-.92-.65.1-.65.1-.65 1.1 0 1.73 1.1 1.73 1.1.92 1.65 2.57 1.2 3.21.92a2.16 2.16 0 01.64-1.47c-2.47-.27-5.04-1.19-5.04-5.5 0-1.1.46-2.1 1.2-2.84a3.76 3.76 0 010-2.93s.91-.28 3.11 1.1c1.8-.49 3.7-.49 5.5 0 2.1-1.38 3.02-1.1 3.02-1.1a3.76 3.76 0 010 2.93c.83.74 1.2 1.74 1.2 2.84 0 4.32-2.58 5.23-5.04 5.5.45.37.82.92.82 2.02v3.03c0 .27.18.64.73.55A11 11 0 0012 1.27" />
          </svg>
          Process.
        </a>
      </Footer>
    </PageShell>
  );
}
