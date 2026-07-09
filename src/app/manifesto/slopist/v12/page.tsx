import { ManifestoProcessLayout, SlopistV12View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v12 — SLOPISM",
  description: "Manifesto process visualization experiment v12.",
};

export default function ManifestoSlopistV12Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V12"
      subtitle="Depth-inspector stack of manifesto layers."
    >
      <SlopistV12View data={data} />
    </ManifestoProcessLayout>
  );
}
