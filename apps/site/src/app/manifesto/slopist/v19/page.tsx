import { ManifestoProcessLayout, SlopistV19View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v19 — SLOPISM",
  description: "Manifesto process visualization experiment v19.",
};

export default function ManifestoSlopistV19Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V19"
      subtitle="Constraint architecture as authorship."
    >
      <SlopistV19View data={data} />
    </ManifestoProcessLayout>
  );
}
