import { ManifestoProcessLayout, SlopistV20View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v20 — SLOPISM",
  description: "Manifesto process visualization experiment v20.",
};

export default function ManifestoSlopistV20Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V20"
      subtitle="Long-form stratigraphic manuscript."
    >
      <SlopistV20View data={data} />
    </ManifestoProcessLayout>
  );
}
