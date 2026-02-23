import { ManifestoProcessLayout, SlopistV23View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v23 — SLOPISM",
  description: "Manifesto process visualization experiment v23.",
};

export default function ManifestoSlopistV23Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V23"
      subtitle="Section DNA strips across candidate genomes."
    >
      <SlopistV23View data={data} />
    </ManifestoProcessLayout>
  );
}
