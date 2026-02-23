import { ManifestoProcessLayout, SlopistV14View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v14 — SLOPISM",
  description: "Manifesto process visualization experiment v14.",
};

export default function ManifestoSlopistV14Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V14"
      subtitle="Full ranking theater and voting arguments."
    >
      <SlopistV14View data={data} />
    </ManifestoProcessLayout>
  );
}
