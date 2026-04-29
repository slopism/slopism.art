import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import {
  buildSiteJsonLd,
  CURATOR_LABEL,
  CURATOR_URL,
  HOME_DESCRIPTION,
  LLMS_FULL_URL,
  LLMS_URL,
  MANIFESTO_MARKDOWN_URL,
  SEO_KEYWORDS,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} - Official Slopist Manifesto`,
    template: `%s - ${SITE_NAME}`,
  },
  description: HOME_DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  keywords: SEO_KEYWORDS,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  other: {
    curator: CURATOR_LABEL,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} - Official Slopist Manifesto`,
    description: HOME_DESCRIPTION,
    locale: "en_US",
    images: [{ url: "/og.png" }],
  },
  twitter: {
    card: "summary",
    site: "@slopism_art",
    creator: "@slopism_art",
    title: `${SITE_NAME} - Official Slopist Manifesto`,
    description: HOME_DESCRIPTION,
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
        <link rel="alternate" type="text/markdown" href={MANIFESTO_MARKDOWN_URL} title="The Slopist Manifesto in Markdown" />
        <link rel="alternate" type="text/plain" href={LLMS_URL} title="SLOPISM LLM context" />
        <link rel="alternate" type="text/plain" href={LLMS_FULL_URL} title="SLOPISM full LLM context" />
        <link rel="author" href={SITE_URL} />
        <link rel="me" href={CURATOR_URL} />
        <link rel="me" href="https://x.com/slopism_art" />
        <link rel="me" href="https://bsky.app/profile/slopism.bsky.social" />
        <link rel="me" href="https://github.com/slopism" />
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
            __html: JSON.stringify(buildSiteJsonLd()),
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
