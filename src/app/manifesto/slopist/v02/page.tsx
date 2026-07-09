import { ManifestoProcessLayout, SlopistV02View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v02 — SLOPISM",
  description: "Manifesto process visualization experiment v02.",
};

export default function ManifestoSlopistV02Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V02"
      subtitle="Growth-ring anatomy of the full process tree."
    >
      <SlopistV02View data={data} />
    </ManifestoProcessLayout>
  );
}
