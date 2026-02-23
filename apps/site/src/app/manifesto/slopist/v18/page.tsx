import { ManifestoProcessLayout, SlopistV18View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v18 — SLOPISM",
  description: "Manifesto process visualization experiment v18.",
};

export default function ManifestoSlopistV18Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V18"
      subtitle="Ouroboros re-ingestion wall."
    >
      <SlopistV18View data={data} />
    </ManifestoProcessLayout>
  );
}
