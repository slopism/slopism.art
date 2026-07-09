import { ManifestoProcessLayout, SlopistV25View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v25 — SLOPISM",
  description: "Manifesto process visualization experiment v25 using VoxCSS.",
};

export default function ManifestoSlopistV25Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V25"
      subtitle="VoxCSS growth-object rendering of full manifesto genealogy."
    >
      <SlopistV25View data={data} />
    </ManifestoProcessLayout>
  );
}
