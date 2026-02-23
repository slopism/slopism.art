import { ManifestoProcessLayout, SlopistV09View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v09 — SLOPISM",
  description: "Manifesto process visualization experiment v09.",
};

export default function ManifestoSlopistV09Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V09"
      subtitle="Metabolic cycle loops across voices and stages."
    >
      <SlopistV09View data={data} />
    </ManifestoProcessLayout>
  );
}
