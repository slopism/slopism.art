import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";
import { SlopismAboutSection } from "@/components/manifesto/SlopismAboutSection";
import { ArtworkStage } from "@/components/gallery/ArtworkStage";
import { AgentPromptSection } from "@/components/agent/AgentPromptSection";
import { ArtworkCard } from "@/components/gallery/ArtworkCard";
import {
  getHeroArtwork,
  getSecondaryArtworks,
} from "@/lib/gallery";

const SITE_URL = "https://slopism.art";
const HOME_TITLE = "SLOPISM | Curated Works of Shaped Slop";
const HOME_DESCRIPTION =
  "The cost of making has collapsed to zero. The cost of choosing well has not. Slopism is an art movement and gallery of works shaped from AI abundance.";

export const metadata: Metadata = {
  title: {
    absolute: HOME_TITLE,
  },
  description: HOME_DESCRIPTION,
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/`,
    siteName: "SLOPISM",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "SLOPISM: Curated Works of Shaped Slop",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@slopism_art",
    creator: "@slopism_art",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function HomePage() {
  const hero = getHeroArtwork();
  const moreWorks = getSecondaryArtworks(3);

  return (
    <PageShell ambient>
      <DeepField />
      <Header />

      <h1 className="sr-only">
        SLOPISM: Curated Gallery of Works Shaped from AI Abundance
      </h1>

      {/* Full-viewport featured artwork above the fold */}
      <ArtworkStage artwork={hero} showScrollCue />

      {/* Below the fold: 2 to 3 more curated works */}
      {moreWorks.length > 0 ? (
        <section
          id="more-works"
          aria-label="More works in the gallery"
          className="relative z-10 mx-auto max-w-[68rem] px-6 pt-20 pb-8 sm:px-8 sm:pt-24"
        >
          <div className="mb-10 flex items-baseline justify-between gap-4">
            <p className="font-display text-[0.6875rem] tracking-[0.16em] uppercase text-app-subtle">
              Selected Works
            </p>
            <Link
              href="/gallery/"
              className="font-display text-[0.6875rem] tracking-[0.14em] uppercase text-app-accent transition-colors hover:text-app-ink"
            >
              Full Gallery &rarr;
            </Link>
          </div>

          <div className="grid gap-10 md:grid-cols-3 md:gap-8">
            {moreWorks.map((artwork) => (
              <ArtworkCard key={artwork.slug} artwork={artwork} />
            ))}
          </div>
        </section>
      ) : null}

      {/* What is Slopism + Manifesto + Declare yourself */}
      <SlopismAboutSection />

      {/* Single quiet section for agent discovery */}
      <AgentPromptSection />

      <Footer className="relative z-10" />
    </PageShell>
  );
}
