import { ManifestoProcessLayout, SlopistV17View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v17 — SLOPISM",
  description: "Manifesto process visualization experiment v17.",
};

export default function ManifestoSlopistV17Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V17"
      subtitle="Suture-map flows from sources to winners."
    >
      <SlopistV17View data={data} />
    </ManifestoProcessLayout>
  );
}
