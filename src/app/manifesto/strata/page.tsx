import { ManifestoProcessLayout, StrataView } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Manifesto Strata — SLOPISM",
  description:
    "Chronological and repository-level archaeology of the Slopist manifesto construction process.",
};

export default function ManifestoStrataPage() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/strata"
      title="STRATA"
      subtitle="Commit geology, archive mass, and the chronological layer-cake of decisions."
    >
      <StrataView data={data} />
    </ManifestoProcessLayout>
  );
}
