import { ManifestoProcessLayout, SlopistPyramidView } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v01 — SLOPISM",
  description:
    "Pyramid stratigraphy view across all manifesto phases: research, drafts, schema, voting, and final surface.",
};

export default function ManifestoSlopistV01Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST v01"
      subtitle="Full genealogy in one grown-object view: strata, dead paths, and metabolic cycles."
    >
      <SlopistPyramidView data={data} />
    </ManifestoProcessLayout>
  );
}
