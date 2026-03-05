import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Header } from "@/layout/Header";
import { Footer } from "@/layout/Footer";
import { PageShell } from "@/layout/PageShell";
import { DeepField } from "@/components/ambient/DeepField";
import { getChain } from "@/services/chain.service";
import { SharedChainViewer } from "./SharedChainViewer";

type Props = {
  params: Promise<{ id: string }>;
};

function buildChainText(nodes: { node: { payload?: unknown } }[]): string {
  return nodes
    .map((n) => {
      const p = n.node.payload;
      if (p && typeof p === "object" && "text" in p) return String((p as { text: string }).text).trim();
      return "";
    })
    .filter(Boolean)
    .join(" ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const chain = await getChain(id);
  if (!chain) return {};

  const fullText = buildChainText(chain.nodes);
  const title = fullText.length > 80 ? `${fullText.slice(0, 77).trim()}…` : fullText;
  const description = fullText.length > 200 ? `${fullText.slice(0, 197).trim()}…` : fullText;
  const url = `https://slopism.art/chain/${id}`;

  return {
    title,
    description,
    openGraph: {
      type: "article",
      title,
      description,
      url,
      siteName: "Slopism",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function SharedChainPage({ params }: Props) {
  const { id } = await params;
  const chain = await getChain(id);
  if (!chain) notFound();

  return (
    <PageShell ambient>
      <DeepField />
      <Header showBack />
      <main className="relative z-10 flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-xl">
          <SharedChainViewer chain={chain} />
        </div>
      </main>
      <Footer className="relative z-10" />
    </PageShell>
  );
}
