import { ManifestoProcessLayout, SlopistV05View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v05 — SLOPISM",
  description: "Manifesto process visualization experiment v05.",
};

export default function ManifestoSlopistV05Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V05"
      subtitle="Research-to-constraint scaffold before synthesis."
    >
      <SlopistV05View data={data} />
    </ManifestoProcessLayout>
  );
}
