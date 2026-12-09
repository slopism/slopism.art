import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";
import {
  getArtworkHref,
  getArtworks,
  getFoundingWorks,
  type FoundingWork,
} from "@/lib/gallery";

const SITE_URL = "https://slopism.art";
const DESCRIPTION =
  "The Slopism Gallery: the Slopist Manifesto, Le Vin Nouveau, and curated works shaped from machine-generated abundance.";

export const metadata: Metadata = {
  title: "Gallery",
  description: DESCRIPTION,
  alternates: {
    canonical: "/gallery/",
    types: {
      "text/markdown": "/gallery/index.md",
      "application/json": "/gallery/index.json",
    },
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/gallery/`,
    siteName: "SLOPISM",
    title: "Gallery | SLOPISM",
    description: DESCRIPTION,
    images: [
      {
        url: "/og/gallery/index.jpg",
        width: 1200,
        height: 630,
        alt: "SLOPISM Gallery",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@slopism_art",
    creator: "@slopism_art",
    title: "Gallery | SLOPISM",
    description: DESCRIPTION,
    images: ["/og/gallery/index.jpg"],
  },
};

export default function GalleryPage() {
  const foundingWorks = getFoundingWorks();
  const artworks = getArtworks();

  const toFoundingItem = (work: FoundingWork) => ({
    slug: work.slug,
    eyebrow: "Founding",
    title: work.title,
    artist: work.artist,
    year: work.year,
    medium: work.medium,
    subtitle: work.subtitle,
    href: work.href,
    image: work.image,
    externalUrl: undefined as string | undefined,
  });

  const items = [
    ...foundingWorks.filter((work) => !work.after).map(toFoundingItem),
    ...artworks.flatMap((artwork) => [
      {
        slug: artwork.slug,
        eyebrow: `No. ${String(artwork.edition).padStart(2, "0")}`,
        title: artwork.title,
        artist: artwork.artist,
        year: artwork.year,
        medium: artwork.medium,
        subtitle: artwork.subtitle,
        href: getArtworkHref(artwork.slug),
        image: artwork.visual.image,
        externalUrl: artwork.externalUrl as string | undefined,
      },
      ...foundingWorks.filter((work) => work.after === artwork.slug).map(toFoundingItem),
    ]),
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "SLOPISM Gallery",
    url: `${SITE_URL}/gallery/`,
    description: DESCRIPTION,
    hasPart: items.map((item, index) => ({
      "@type": "CreativeWork",
      position: index + 1,
      name: item.title,
      description: item.subtitle,
      url: `${SITE_URL}${item.href}`,
      ...(item.externalUrl ? { sameAs: item.externalUrl } : {}),
      creator: {
        "@type": "Person",
        name: item.artist,
      },
    })),
  };

  return (
    <PageShell ambient>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <DeepField />
      <Header />

      <main className="relative z-10 mx-auto max-w-[56rem] px-6 pt-28 pb-20 sm:px-8">
        <header className="mb-14">
          <p className="font-display text-[0.6875rem] tracking-[0.16em] uppercase text-app-accent">
            Gallery
          </p>
          <h1 className="mt-3 font-body text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-tight text-app-ink">
            Works of Slopism
          </h1>
        </header>

        <ol className="divide-y divide-app-border/70 border-y border-app-border/70">
          {items.map((item, index) => (
            <li key={item.slug}>
              <Link
                href={item.href}
                className="group grid items-center gap-5 py-7 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-7"
              >
                <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-app-elevated">
                  <img
                    src={item.image}
                    alt={`${item.title} by ${item.artist}`}
                    loading={index < 2 ? "eager" : "lazy"}
                    className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[0.625rem] tracking-[0.16em] uppercase text-app-subtle">
                    {item.eyebrow} &middot; {item.medium} &middot; {item.year}
                  </p>
                  <h2 className="mt-1.5 font-body text-[1.375rem] font-medium text-app-ink transition-colors group-hover:text-app-accent">
                    {item.title}
                  </h2>
                  <p className="mt-1 font-display text-[0.6875rem] text-app-muted">
                    {item.artist}
                  </p>
                  <p className="mt-2.5 font-body text-[0.875rem] leading-relaxed text-app-muted">
                    {item.subtitle}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      </main>

      <Footer className="relative z-10" />
    </PageShell>
  );
}
