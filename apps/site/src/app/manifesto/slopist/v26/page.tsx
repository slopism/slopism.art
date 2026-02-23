import { ManifestoProcessLayout, SlopistV26View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v26 — SLOPISM",
  description: "Manifesto process visualization experiment v26 using VoxCSS filtration staging.",
};

export default function ManifestoSlopistV26Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V26"
      subtitle="VoxCSS filtration stage: final face first, pipeline depth behind."
    >
      <SlopistV26View data={data} />
    </ManifestoProcessLayout>
  );
}
