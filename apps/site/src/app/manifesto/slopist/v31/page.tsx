import { ManifestoProcessLayout, SlopistV31View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v31 — SLOPISM",
  description: "Manifesto process visualization experiment v31 using VoxCSS clustered lattice topology.",
};

export default function ManifestoSlopistV31Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V31"
      subtitle="VoxCSS clustered lattice graph: front manifesto face plus branch-readable genealogy behind it."
    >
      <SlopistV31View data={data} />
    </ManifestoProcessLayout>
  );
}
