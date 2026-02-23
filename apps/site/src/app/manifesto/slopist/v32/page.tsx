import { ManifestoProcessLayout, SlopistV32View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v32 — SLOPISM",
  description: "Manifesto process visualization experiment v32 using VoxCSS ant-nest chamber topology.",
};

export default function ManifestoSlopistV32Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V32"
      subtitle="VoxCSS ant nest: chambered process archaeology with a readable final manifesto face."
    >
      <SlopistV32View data={data} />
    </ManifestoProcessLayout>
  );
}
