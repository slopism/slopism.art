import Link from "next/link";

const VERSIONS = [
  { id: "v01", status: "built", note: "Pyramid stratigraphy baseline." },
  { id: "v02", status: "built", note: "Growth rings and root nutrients." },
  { id: "v03", status: "built", note: "Voice bodies and section sutures." },
  { id: "v04", status: "built", note: "Dead path archive and graveyard." },
  { id: "v05", status: "built", note: "Research-to-constraint canopy." },
  { id: "v06", status: "built", note: "Ballot pressure matrix." },
  { id: "v07", status: "built", note: "Commit tectonics and mass." },
  { id: "v08", status: "built", note: "Section archaeology blocks." },
  { id: "v09", status: "built", note: "Metabolic loop anatomy." },
  { id: "v10", status: "built", note: "Total atlas single plate." },
  { id: "v11", status: "built", note: "Voxel-style strata massing." },
  { id: "v12", status: "built", note: "Depth inspector stack." },
  { id: "v13", status: "built", note: "Five-model diary arcs." },
  { id: "v14", status: "built", note: "Ballot theater." },
  { id: "v15", status: "built", note: "Archive cartography." },
  { id: "v16", status: "built", note: "Rejected choir." },
  { id: "v17", status: "built", note: "Suture flow SVG map." },
  { id: "v18", status: "built", note: "Ouroboros wall." },
  { id: "v19", status: "built", note: "Constraint architecture." },
  { id: "v20", status: "built", note: "Stratigraphic manuscript." },
  { id: "v21", status: "built", note: "Relation taxonomy." },
  { id: "v22", status: "built", note: "Research constellation SVG." },
  { id: "v23", status: "built", note: "Section DNA strips." },
  { id: "v24", status: "built", note: "Manifesto crystal SVG." },
  { id: "v25", status: "built", note: "VoxCSS growth organism." },
  { id: "v26", status: "built", note: "VoxCSS filtration stage." },
  { id: "v28", status: "built", note: "VoxCSS lattice cathedral." },
  { id: "v29", status: "built", note: "VoxCSS spatial 2-1-2 progression." },
  { id: "v30", status: "built", note: "VoxCSS orbital model stages." },
  { id: "v31", status: "built", note: "VoxCSS clustered branch topology." },
  { id: "v32", status: "built", note: "VoxCSS ant-nest chambers and tunnels." },
  { id: "v33", status: "built", note: "Strict T/U/V strata grammar in VoxCSS." },
];

function getStatusLabel(status: string) {
  return status === "built" ? "Built" : "Open";
}

export function SlopistIndexView() {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Slopist Lab
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          These are not templates. Each version is an independent artistic hypothesis built from
          the same genealogy data and kept as a living sequence.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {VERSIONS.map((version) => (
          <Link
            key={version.id}
            href={`/manifesto/slopist/${version.id}`}
            className="rounded-2xl bg-[rgba(18,18,26,0.62)] p-5 transition-colors hover:bg-[rgba(18,18,26,0.78)]"
          >
            <p className="font-display text-[0.6875rem] tracking-[0.18em] text-app-accent uppercase">
              {version.id}
            </p>
            <p className="mt-2 font-body text-[0.875rem] text-app-ink">{version.note}</p>
            <span className="mt-3 inline-flex rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
              {getStatusLabel(version.status)}
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
