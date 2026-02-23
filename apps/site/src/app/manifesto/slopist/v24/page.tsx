import { ManifestoProcessLayout, SlopistV24View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v24 — SLOPISM",
  description: "Manifesto process visualization experiment v24.",
};

export default function ManifestoSlopistV24Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V24"
      subtitle="Radial crystal facets of process mass."
    >
      <SlopistV24View data={data} />
    </ManifestoProcessLayout>
  );
}
