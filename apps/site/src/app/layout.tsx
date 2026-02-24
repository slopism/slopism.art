import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

const SITE_URL = "https://slopism.art";
const DESCRIPTION =
  "The cost of making has collapsed to zero. The cost of choosing well has not. Slopism is the movement that takes judgment seriously, precisely because the machine cannot.";

export const metadata: Metadata = {
  title: {
    default: "SLOPISM — The Art of the Unintended Sentence",
    template: "%s — SLOPISM",
  },
  description: DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  keywords: [
    "slopism",
    "AI art",
    "art movement",
    "AI slop",
    "the art of the unintended sentence",
    "curator economy",
    "post-AI art",
    "digital readymade",
    "art of selection",
    "Neo-Dada",
    "appropriation art",
    "avant-garde",
    "exquisite corpse",
  ],
  authors: [{ name: "Juan Cruz Fortunatti", url: "https://ledeluge.me" }],
  creator: "Juan Cruz Fortunatti",
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "SLOPISM",
    title: "SLOPISM — The Art of the Unintended Sentence",
    description: DESCRIPTION,
    locale: "en_US",
    images: [{ url: "/og.png" }],
  },
  twitter: {
    card: "summary",
    site: "@slopism_art",
    creator: "@jcfortunatti",
    title: "SLOPISM — The Art of the Unintended Sentence",
    description: DESCRIPTION,
    images: ["/og-s.png"],
  },
  robots: { index: true, follow: true },
  alternates: { canonical: SITE_URL },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-48.png", type: "image/png", sizes: "48x48" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0f",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-app-bg text-app-ink font-body antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "SLOPISM",
              alternateName: "Slopism",
              url: SITE_URL,
              description: DESCRIPTION,
              sameAs: [
                "https://x.com/slopism_art",
                "https://bsky.app/profile/slopism.bsky.social",
                "https://github.com/slopism",
                "https://github.com/slopism/manifesto",
                "https://www.instagram.com/slopism.art",
              ],
              founder: {
                "@type": "Person",
                name: "Juan Cruz Fortunatti",
                sameAs: [
                  "https://x.com/jcfortunatti",
                  "https://linkedin.com/in/juancfortunatti",
                  "https://instagram.com/ledeluge",
                ],
              },
            }),
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
