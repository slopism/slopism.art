import { ManifestoProcessLayout, SlopistV07View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v07 — SLOPISM",
  description: "Manifesto process visualization experiment v07.",
};

export default function ManifestoSlopistV07Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V07"
      subtitle="Commit tectonics and archive geology."
    >
      <SlopistV07View data={data} />
    </ManifestoProcessLayout>
  );
}
