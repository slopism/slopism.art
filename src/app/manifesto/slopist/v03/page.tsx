import { ManifestoProcessLayout, SlopistV03View } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Slopist v03 — SLOPISM",
  description: "Manifesto process visualization experiment v03.",
};

export default function ManifestoSlopistV03Page() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST V03"
      subtitle="Voice-level organism map across all phases."
    >
      <SlopistV03View data={data} />
    </ManifestoProcessLayout>
  );
}
