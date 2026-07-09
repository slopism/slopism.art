import { ManifestoProcessLayout, SlopistV11View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v11 — SLOPISM",
  description: "Manifesto process visualization experiment v11.",
};

export default function ManifestoSlopistV11Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V11"
      subtitle="Voxel strata massing of generated vs kept matter."
    >
      <SlopistV11View data={data} />
    </ManifestoProcessLayout>
  );
}
