import { ManifestoProcessLayout, SlopistV21View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v21 — SLOPISM",
  description: "Manifesto process visualization experiment v21.",
};

export default function ManifestoSlopistV21Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V21"
      subtitle="Relation taxonomy of the whole graph grammar."
    >
      <SlopistV21View data={data} />
    </ManifestoProcessLayout>
  );
}
