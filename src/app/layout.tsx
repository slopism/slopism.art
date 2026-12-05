import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

const SITE_URL = "https://slopism.art";
const DESCRIPTION =
  "The cost of making has collapsed to zero. The cost of choosing well has not. Slopism is the movement that takes judgment seriously, precisely because the machine cannot.";

export const metadata: Metadata = {
  title: {
    default: "SLOPISM",
    template: "%s | SLOPISM",
  },
  description: DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  keywords: [
    "slopism",
    "slopsism",
    "slopism gallery",
    "AI art",
    "art movement",
    "AI slop",
    "the art of the unintended sentence",
    "AI slop backlash",
    "anti-AI art",
    "AI art vs human art",
    "is AI art real art",
    "dead internet theory",
    "curator economy",
    "post-AI art",
    "digital readymade",
    "art of selection",
    "model collapse",
    "synthetic content",
    "Neo-Dada",
    "appropriation art",
    "found object art",
    "avant-garde",
    "avant-garde art",
    "exquisite corpse",
  ],
  authors: [{ name: "Juan Cruz Fortunatti", url: "https://ledeluge.me" }],
  creator: "Juan Cruz Fortunatti",
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "SLOPISM",
    title: "SLOPISM",
    description: DESCRIPTION,
    locale: "en_US",
    images: [{ url: "/og.png" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@slopism_art",
    creator: "@slopism_art",
    title: "SLOPISM",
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
        <link rel="sitemap" type="application/xml" href="/sitemap.xml" />
        <link rel="help" href="/skill.md" title="Slopism agent protocol" />
        <link rel="alternate" type="text/plain" href="/llms.txt" title="Slopism llms.txt" />
        <link
          rel="alternate"
          type="text/markdown"
          href="/gallery/index.md"
          title="Slopism gallery Markdown index"
        />
        <link
          rel="alternate"
          type="application/json"
          href="/gallery/index.json"
          title="Slopism gallery JSON index"
        />
        <script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-F6917MT0WG"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-F6917MT0WG');`,
          }}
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
                "https://github.com/slopism/slopism.art",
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
              keywords: [
                "slopism",
                "slopsism",
                "slopism gallery",
                "AI art",
                "art movement",
                "AI slop",
                "the art of the unintended sentence",
                "AI slop backlash",
                "anti-AI art",
                "AI art vs human art",
                "is AI art real art",
                "dead internet theory",
                "curator economy",
                "post-AI art",
                "digital readymade",
                "art of selection",
                "model collapse",
                "synthetic content",
                "Neo-Dada",
                "appropriation art",
                "found object art",
                "avant-garde",
                "avant-garde art",
              ],
            }),
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
