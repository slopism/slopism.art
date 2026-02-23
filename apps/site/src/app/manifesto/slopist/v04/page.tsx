import { ManifestoProcessLayout, SlopistV04View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v04 — SLOPISM",
  description: "Manifesto process visualization experiment v04.",
};

export default function ManifestoSlopistV04Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V04"
      subtitle="Visible dead paths and curation burials."
    >
      <SlopistV04View data={data} />
    </ManifestoProcessLayout>
  );
}
