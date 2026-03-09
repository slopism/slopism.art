import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "./plugins/db.js";
import { buildOctree } from "./octree/build.js";
import { propagateSummaries } from "./octree/summarize.js";
import { buildRootTopology } from "./octree/topology.js";
import { writePositions } from "./services/layout.service.js";
import { writeOctreeNodesWithRootLayers } from "./services/octree.service.js";
import type { LayoutResult } from "./lab/types.js";

const MAX_PER_LEAF = 200;
const SAMPLE_BUDGET = 1000;

function parseStringArg(args: string[], name: string): string | null {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return null;
  return fromArg.slice(name.length + 3);
}

async function main() {
  const args = process.argv.slice(2);
  const inputPath = parseStringArg(args, "input")
    ?? path.resolve(process.cwd(), "tmp/layout-result.json");

  const result = JSON.parse(await fs.readFile(inputPath, "utf8")) as LayoutResult;
  const dbNodeIds = new Set(
    (
      await prisma.node.findMany({
        select: { id: true },
      })
    ).map((node) => node.id),
  );

  const updates = result.nodes
    .filter((node) => dbNodeIds.has(node.id))
    .map((node) => ({
      id: node.id,
      x: node.x,
      y: node.y,
      z: node.z,
    }));

  if (updates.length === 0) {
    throw new Error(`No matching nodes found to apply from ${inputPath}`);
  }

  await writePositions(updates, {
    clearDirtyForIds: [...dbNodeIds],
  });

  const points = updates.map((update) => ({
    id: update.id,
    x: update.x,
    y: update.y,
    z: update.z,
    clusterId: null,
  }));

  const edges = await prisma.edge.findMany({
    where: {
      parentId: { in: updates.map((update) => update.id) },
      childId: { in: updates.map((update) => update.id) },
    },
    select: {
      parentId: true,
      childId: true,
      creditScore: true,
    },
  });

  const tree = buildOctree(points, {
    maxPerLeaf: MAX_PER_LEAF,
    sampleBudget: SAMPLE_BUDGET,
  });
  propagateSummaries(tree);
  const rootLayers = buildRootTopology(tree.bounds, points, edges);
  await writeOctreeNodesWithRootLayers(tree, rootLayers);

  console.log(
    JSON.stringify(
      {
        inputPath,
        appliedNodes: updates.length,
        edgeCount: edges.length,
        fixedNodeCount: result.fixedNodeIds.length,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
