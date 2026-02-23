import { ManifestoProcessLayout, SlopistIndexView } from "@/components/manifestoProcess";

export const metadata = {
  title: "Slopist Lab — SLOPISM",
  description:
    "Exploratory manifesto-process visualizations. Each version is a separate artistic hypothesis.",
};

export default function ManifestoSlopistIndexPage() {
  return (
    <ManifestoProcessLayout
      activeHref="/manifesto/slopist"
      title="SLOPIST LAB"
      subtitle="Living sequence of process-first visual experiments."
    >
      <SlopistIndexView />
    </ManifestoProcessLayout>
  );
}
