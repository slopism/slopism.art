import { ManifestoProcessLayout, SlopistV30View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v30 — SLOPISM",
  description: "Manifesto process visualization experiment v30 using VoxCSS orbital stage composition.",
};

export default function ManifestoSlopistV30Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V30"
      subtitle="VoxCSS orbital staging: each model layer forms a non-linear ring, then converges into the manifesto."
    >
      <SlopistV30View data={data} />
    </ManifestoProcessLayout>
  );
}
