import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "@/layout/Header";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";
import { LeVinNouveauPanels } from "./LeVinNouveauPanels";

const SITE_URL = "https://slopism.art";
const DESCRIPTION =
  "Le Vin Nouveau: an AI-written exquisite corpse preserved as a frozen 3D graph of fragments and 100 surviving human-voted paths.";

export const metadata: Metadata = {
  title: "Le Vin Nouveau",
  description: DESCRIPTION,
  alternates: {
    canonical: "/le-vin-nouveau/",
  },
  openGraph: {
    type: "article",
    url: `${SITE_URL}/le-vin-nouveau/`,
    siteName: "SLOPISM",
    title: "Le Vin Nouveau | SLOPISM",
    description: DESCRIPTION,
    images: [{ url: "/og.png", alt: "Le Vin Nouveau 3D graph archive" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@slopism_art",
    creator: "@slopism_art",
    title: "Le Vin Nouveau | SLOPISM",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function LeVinNouveauPage() {
  return (
    <PageShell ambient>
      <DeepField />
      <Header showBack />
      <h1 className="sr-only">Le Vin Nouveau: Frozen 3D Exquisite Corpse Archive</h1>
      <Suspense fallback={null}>
        <LeVinNouveauPanels />
      </Suspense>
    </PageShell>
  );
}
