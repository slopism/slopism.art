import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Header } from "@/layout/Header";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";
import { LeVinNouveauPanels } from "../LeVinNouveauPanels";
import { getFrozenChainBySlug, getFrozenChainEntries } from "@/lib/frozenChains";

const SITE_URL = "https://slopism.art";

type ChainPageProps = {
  params: Promise<{ chainId: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return getFrozenChainEntries().map((entry) => ({
    chainId: entry.slug,
  }));
}

export async function generateMetadata({ params }: ChainPageProps): Promise<Metadata> {
  const { chainId } = await params;
  const entry = getFrozenChainBySlug(chainId);
  if (!entry) return {};

  const title = `${entry.title} | Le Vin Nouveau`;
  const path = `/le-vin-nouveau/${entry.slug}`;
  const image = `/og/chains/${entry.slug}.png`;

  return {
    title,
    description: entry.description,
    robots: {
      index: false,
      follow: true,
    },
    alternates: {
      canonical: path,
    },
    openGraph: {
      type: "article",
      url: `${SITE_URL}${path}`,
      siteName: "SLOPISM",
      title,
      description: entry.description,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: entry.description,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: entry.description,
      images: [image],
    },
  };
}

export default async function ChainPage({ params }: ChainPageProps) {
  const { chainId } = await params;
  const entry = getFrozenChainBySlug(chainId);
  if (!entry) notFound();

  return (
    <PageShell ambient>
      <DeepField />
      <Header showBack />
      <Suspense fallback={null}>
        <LeVinNouveauPanels initialChain={entry.candidate} readOnly />
      </Suspense>
    </PageShell>
  );
}
