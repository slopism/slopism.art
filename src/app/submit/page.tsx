import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";

const SITE_URL = "https://slopism.art";
const ISSUE_FORM_URL =
  "https://github.com/slopism/slopism.art/issues/new?template=submit-artwork.yml";
const CONTRIBUTING_URL =
  "https://github.com/slopism/slopism.art/blob/main/CONTRIBUTING.md";
const DESCRIPTION =
  "Suggest a Slopist artwork for the SLOPISM gallery through our structured GitHub issue form.";

export const metadata: Metadata = {
  title: "Submit",
  description: DESCRIPTION,
  alternates: {
    canonical: "/submit/",
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/submit/`,
    siteName: "SLOPISM",
    title: "Submit an Artwork | SLOPISM",
    description: DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "SLOPISM" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@slopism_art",
    creator: "@slopism_art",
    title: "Submit an Artwork | SLOPISM",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function SubmitPage() {
  return (
    <PageShell ambient>
      <DeepField />
      <Header />

      <main className="relative z-10 mx-auto max-w-[38rem] px-6 pt-32 pb-24 sm:px-8">
        <p className="font-display text-[0.6875rem] tracking-[0.16em] uppercase text-app-accent">
          Submit
        </p>
        <h1 className="mt-3 font-body text-[clamp(1.75rem,4vw,2.625rem)] font-medium leading-tight text-app-ink">
          Suggest a Slopist artwork
        </h1>

        <div className="mt-6 space-y-5 font-body text-[1rem] leading-[1.8] text-app-muted">
          <p>
            If you made or found a work shaped out of AI abundance that belongs in the{" "}
            <Link
              href="/gallery/"
              className="text-app-ink underline decoration-app-border underline-offset-4 transition-colors hover:text-app-accent"
            >
              gallery
            </Link>
            , submit it through our GitHub issue form.
          </p>
          <p>
            One work per issue, a working public link, creator credit, and a short non-promotional description (1 to 3 sentences). An automated check validates the form and checks for duplicates before a curator reviews it.
          </p>
        </div>

        <div className="mt-9 flex flex-wrap items-center gap-4">
          <a
            href={ISSUE_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-full border border-[rgba(212,168,42,0.3)] bg-[rgba(212,168,42,0.08)] px-5 py-2.5 font-body text-[0.875rem] font-medium text-app-accent transition-colors hover:border-[rgba(212,168,42,0.55)] hover:bg-[rgba(212,168,42,0.14)]"
          >
            Open GitHub submission form &#x2197;
          </a>
          <a
            href={CONTRIBUTING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-display text-[0.6875rem] tracking-[0.12em] uppercase text-app-subtle transition-colors hover:text-app-ink"
          >
            CONTRIBUTING.md &#x2197;
          </a>
        </div>
      </main>

      <Footer className="relative z-10" />
    </PageShell>
  );
}
