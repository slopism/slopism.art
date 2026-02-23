import { ManifestoProcessLayout, SlopistV06View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v06 — SLOPISM",
  description: "Manifesto process visualization experiment v06.",
};

export default function ManifestoSlopistV06Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V06"
      subtitle="Rank-pressure matrix for every ballot."
    >
      <SlopistV06View data={data} />
    </ManifestoProcessLayout>
  );
}
