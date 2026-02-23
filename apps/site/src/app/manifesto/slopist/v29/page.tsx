import { ManifestoProcessLayout, SlopistV29View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v29 — SLOPISM",
  description: "Manifesto process visualization experiment v29 using VoxCSS spatial lattice staging.",
};

export default function ManifestoSlopistV29Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V29"
      subtitle="VoxCSS spatial lattice: step progression with a non-linear 2-1-2 voice formation."
    >
      <SlopistV29View data={data} />
    </ManifestoProcessLayout>
  );
}
