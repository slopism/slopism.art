import { ManifestoProcessLayout, SlopistV13View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v13 — SLOPISM",
  description: "Manifesto process visualization experiment v13.",
};

export default function ManifestoSlopistV13Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V13"
      subtitle="Diary arcs for each model voice."
    >
      <SlopistV13View data={data} />
    </ManifestoProcessLayout>
  );
}
