import { ManifestoProcessLayout, SlopistV08View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v08 — SLOPISM",
  description: "Manifesto process visualization experiment v08.",
};

export default function ManifestoSlopistV08Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V08"
      subtitle="Section archaeology from source to surface."
    >
      <SlopistV08View data={data} />
    </ManifestoProcessLayout>
  );
}
