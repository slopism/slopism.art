import { ManifestoProcessLayout, SlopistV16View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v16 — SLOPISM",
  description: "Manifesto process visualization experiment v16.",
};

export default function ManifestoSlopistV16Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V16"
      subtitle="Rejected choir of non-winning lines."
    >
      <SlopistV16View data={data} />
    </ManifestoProcessLayout>
  );
}
