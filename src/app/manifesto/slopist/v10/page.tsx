import { ManifestoProcessLayout, SlopistV10View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v10 — SLOPISM",
  description: "Manifesto process visualization experiment v10.",
};

export default function ManifestoSlopistV10Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V10"
      subtitle="Single-plate atlas: all strata in one field."
    >
      <SlopistV10View data={data} />
    </ManifestoProcessLayout>
  );
}
