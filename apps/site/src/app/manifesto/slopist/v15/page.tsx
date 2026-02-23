import { ManifestoProcessLayout, SlopistV15View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v15 — SLOPISM",
  description: "Manifesto process visualization experiment v15.",
};

export default function ManifestoSlopistV15Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V15"
      subtitle="Archive cartography and process terrain."
    >
      <SlopistV15View data={data} />
    </ManifestoProcessLayout>
  );
}
