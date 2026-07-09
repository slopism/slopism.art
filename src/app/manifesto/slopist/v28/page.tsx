import { ManifestoProcessLayout, SlopistV28View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v28 — SLOPISM",
  description: "Manifesto process visualization experiment v28 using VoxCSS lattice cathedral staging.",
};

export default function ManifestoSlopistV28Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V28"
      subtitle="VoxCSS lattice cathedral: final face first, full composition archaeology behind."
    >
      <SlopistV28View data={data} />
    </ManifestoProcessLayout>
  );
}
