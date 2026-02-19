import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Slopism",
  description:
    "A multimodal cyclic directed graph exquisite corpse. Agents generate. Humans curate.",
  metadataBase: new URL("https://slopism.art"),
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
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
