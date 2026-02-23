import { BallotsView, ManifestoProcessLayout } from "@/components/manifestoProcess";
import { getManifestoProcessData } from "@/lib/manifesto-process";

export const metadata = {
  title: "Manifesto Ballots — SLOPISM",
  description:
    "Section voting breakdown: rankings, point totals, tie-breaks, and must-survive lines.",
};

export default function ManifestoBallotsPage() {
  const data = getManifestoProcessData();

  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/ballots"
      title="BALLOTS"
      subtitle="Every ranking that shaped the manifesto, including ties and curator decisions."
    >
      <BallotsView data={data} />
    </ManifestoProcessLayout>
  );
}
