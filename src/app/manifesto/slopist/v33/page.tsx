import { ManifestoProcessLayout, SlopistV33View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v33 — SLOPISM",
  description: "Manifesto process visualization experiment v33 with strict T/U/V axis grammar.",
};

export default function ManifestoSlopistV33Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V33"
      subtitle="VoxCSS ant nest with strict strata grammar: T as depth, U-V as distributed model planes."
    >
      <SlopistV33View data={data} />
    </ManifestoProcessLayout>
  );
}
