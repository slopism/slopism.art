import fs from "node:fs/promises";
import path from "node:path";
import { fetchAllNodesAndEdges } from "./services/layout.service.js";
import type { LayoutSnapshot } from "./lab/types.js";

const DEFAULT_FIXED_IDS = [
  "node_le_cadavre",
  "node_exquis",
  "node_boira",
  "node_le_vin",
  "node_nouveau",
];

function parseStringArg(args: string[], name: string): string | null {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return null;
  return fromArg.slice(name.length + 3);
}

async function main() {
  const args = process.argv.slice(2);
  const outputPath = parseStringArg(args, "output")
    ?? path.resolve(process.cwd(), "tmp/layout-snapshot.json");
  const fixedIdsArg = parseStringArg(args, "fixed-ids");
  const fixedNodeIds = (fixedIdsArg ? fixedIdsArg.split(",") : DEFAULT_FIXED_IDS)
    .map((id) => id.trim())
    .filter(Boolean);

  const { nodes, edges } = await fetchAllNodesAndEdges();
  const snapshot: LayoutSnapshot = {
    generatedAt: new Date().toISOString(),
    fixedNodeIds,
    nodes,
    edges,
  };

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(snapshot, null, 2));

  console.log(
    JSON.stringify(
      {
        outputPath,
        nodeCount: snapshot.nodes.length,
        edgeCount: snapshot.edges.length,
        fixedNodeCount: snapshot.fixedNodeIds.length,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
