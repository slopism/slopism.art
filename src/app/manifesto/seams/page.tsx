import { ManifestoProcessLayout, SeamsView } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Manifesto Seams — SLOPISM",
  description:
    "Lineage map of winning sections, source voices, and curation seams inside the Slopist manifesto.",
};

export default function ManifestoSeamsPage() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/seams"
      title="SEAMS"
      subtitle="Winning surface and buried source voices in one curation map."
    >
      <SeamsView data={data} />
    </ManifestoProcessLayout>
  );
}
