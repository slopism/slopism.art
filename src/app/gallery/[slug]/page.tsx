import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";
import { ArtworkStage } from "@/components/gallery/ArtworkStage";
import { SlopismAboutSection } from "@/components/manifesto/SlopismAboutSection";
import {
  getAdjacentArtworks,
  getArtworkBySlug,
  getArtworkHref,
  getArtworkJsonHref,
  getArtworkMarkdownHref,
  getArtworkOgImage,
  getArtworks,
} from "@/lib/gallery";

const SITE_URL = "https://slopism.art";

type ArtworkPageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return getArtworks().map((artwork) => ({
    slug: artwork.slug,
  }));
}

export async function generateMetadata({ params }: ArtworkPageProps): Promise<Metadata> {
  const { slug } = await params;
  const artwork = getArtworkBySlug(slug);
  if (!artwork) return {};

  const canonicalPath = getArtworkHref(artwork.slug);
  const ogImage = getArtworkOgImage(artwork.slug);
  const title = `${artwork.title} by ${artwork.artist}`;
  const rawDescription = `${artwork.title} by ${artwork.artist} (${artwork.year}): ${artwork.subtitle}`;
  const description =
    rawDescription.length <= 158
      ? rawDescription
      : `${rawDescription.slice(0, 155).trimEnd()}...`;

  return {
    title,
    description,
    keywords: [
      artwork.title,
      artwork.artist,
      artwork.medium,
      "Slopism",
      "Slopism gallery",
      "AI art",
      "shaped slop",
      ...artwork.tools,
    ],
    alternates: {
      canonical: canonicalPath,
      types: {
        "text/markdown": getArtworkMarkdownHref(artwork.slug),
        "application/json": getArtworkJsonHref(artwork.slug),
      },
    },
    openGraph: {
      type: "article",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: "SLOPISM",
      title: `${artwork.title} | SLOPISM`,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${artwork.title} by ${artwork.artist}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@slopism_art",
      creator: "@slopism_art",
      title: `${artwork.title} | SLOPISM`,
      description,
      images: [ogImage],
    },
  };
}

export default async function ArtworkPage({ params }: ArtworkPageProps) {
  const { slug } = await params;
  const artwork = getArtworkBySlug(slug);
  if (!artwork) notFound();

  const { prev, next } = getAdjacentArtworks(artwork.slug);
  const canonicalUrl = `${SITE_URL}${getArtworkHref(artwork.slug)}`;
  const ogImageUrl = `${SITE_URL}${getArtworkOgImage(artwork.slug)}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CreativeWork",
        name: artwork.title,
        description: artwork.summary,
        url: canonicalUrl,
        sameAs: artwork.externalUrl,
        image: ogImageUrl,
        dateCreated: artwork.year,
        datePublished: artwork.addedAt,
        artform: artwork.medium,
        creator: {
          "@type": "Person",
          name: artwork.artist,
          ...(artwork.artistUrl ? { url: artwork.artistUrl } : {}),
        },
        isPartOf: {
          "@type": "CollectionPage",
          name: "SLOPISM Gallery",
          url: `${SITE_URL}/gallery/`,
        },
        keywords: [artwork.medium, "Slopism", "shaped slop", ...artwork.tools],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "SLOPISM",
            item: `${SITE_URL}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Gallery",
            item: `${SITE_URL}/gallery/`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: artwork.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <PageShell ambient>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <DeepField />
      <Header />

      {/* Full-viewport artwork stage with Curator's Note beside it on desktop */}
      <ArtworkStage artwork={artwork} headingLevel="h1" />

      {/* Below the fold: quiet gallery navigation + Slopism introduction and declaration */}
      <main className="relative z-10">
        {(prev || next) ? (
          <nav
            aria-label="Adjacent works"
            className="mx-auto grid max-w-[44rem] grid-cols-3 items-center gap-4 px-6 pt-12 font-display text-[0.6875rem] tracking-[0.12em] uppercase sm:px-8"
          >
            <div className="justify-self-start">
              {prev ? (
                <Link
                  href={getArtworkHref(prev.slug)}
                  className="text-app-muted transition-colors hover:text-app-accent"
                >
                  &larr; {prev.title}
                </Link>
              ) : null}
            </div>
            <Link
              href="/gallery/"
              className="justify-self-center text-app-subtle transition-colors hover:text-app-ink"
            >
              All works
            </Link>
            <div className="justify-self-end">
              {next ? (
                <Link
                  href={getArtworkHref(next.slug)}
                  className="text-app-muted transition-colors hover:text-app-accent"
                >
                  {next.title} &rarr;
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}

        <SlopismAboutSection className="pt-14 pb-12" />
      </main>

      <Footer className="relative z-10" />
    </PageShell>
  );
}
