import { ManifestoProcessLayout, SlopistV22View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v22 — SLOPISM",
  description: "Manifesto process visualization experiment v22.",
};

export default function ManifestoSlopistV22Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V22"
      subtitle="Research constellation and source orbit."
    >
      <SlopistV22View data={data} />
    </ManifestoProcessLayout>
  );
}
