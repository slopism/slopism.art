/**
 * One-shot octree rebuild. Run with: npx tsx src/rebuild-octree.ts
 * Forces a full rebuild of the octree with additive LOD positions.
 */
import { prisma } from "./plugins/db.js";
import { buildOctree } from "./octree/build.js";
import { propagateSummaries } from "./octree/summarize.js";
import { buildRootTopology } from "./octree/topology.js";
import { writeOctreeNodesWithRootLayers } from "./services/octree.service.js";

const MAX_PER_LEAF = 200;
const SAMPLE_BUDGET = 1000;

async function main() {
  console.log("Fetching all positioned nodes...");
  const nodes = await prisma.node.findMany({
    where: {
      prunedAt: null,
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      clusterId: true,
    },
  });

  console.log(`Found ${nodes.length} positioned nodes`);

  const points = nodes.map((n) => ({
    id: n.id,
    x: n.layoutX!,
    y: n.layoutY!,
    z: n.layoutZ!,
    clusterId: n.clusterId,
  }));
  const edges = await prisma.edge.findMany({
    where: {
      parent: {
        prunedAt: null,
        layoutX: { not: null },
        layoutY: { not: null },
        layoutZ: { not: null },
      },
      child: {
        prunedAt: null,
        layoutX: { not: null },
        layoutY: { not: null },
        layoutZ: { not: null },
      },
    },
    select: {
      parentId: true,
      childId: true,
      creditScore: true,
    },
  });

  console.log("Building octree with additive LOD...");
  const tree = buildOctree(points, {
    maxPerLeaf: MAX_PER_LEAF,
    sampleBudget: SAMPLE_BUDGET,
  });
  propagateSummaries(tree);
  const rootLayers = buildRootTopology(tree.bounds, points, edges);

  // Count cells, positions, and levels
  let cellCount = 0;
  let internalPositions = 0;
  let leafPositions = 0;
  let totalBoundary = 0;
  let totalInterior = 0;
  const levelCounts = new Map<number, { cells: number; positions: number }>();
  function countCells(cell: typeof tree): void {
    cellCount++;
    const entry = levelCounts.get(cell.level) ?? { cells: 0, positions: 0 };
    entry.cells++;
    entry.positions += cell.positions.length;
    levelCounts.set(cell.level, entry);
    for (const pos of cell.positions) {
      if (pos.isBoundary) totalBoundary++;
      else totalInterior++;
    }
    if (cell.children) {
      internalPositions += cell.positions.length;
      for (const child of cell.children) countCells(child);
    } else {
      leafPositions += cell.positions.length;
    }
  }
  countCells(tree);

  console.log(`Tree: ${cellCount} cells`);
  console.log(`  Root positions: ${tree.positions.length}`);
  console.log(`  Total internal positions: ${internalPositions}`);
  console.log(`  Total leaf positions: ${leafPositions}`);
  console.log(`  Sum: ${internalPositions + leafPositions} (should equal ${nodes.length})`);
  console.log(`  Boundary: ${totalBoundary} (${((totalBoundary / (totalBoundary + totalInterior)) * 100).toFixed(1)}%)`);
  console.log(`  Interior: ${totalInterior}`);
  console.log(`\n  Level distribution:`);
  for (const [level, data] of [...levelCounts.entries()].sort((a, b) => a[0] - b[0])) {
    console.log(`    Level ${level}: ${data.cells} cells, ${data.positions} positions`);
  }

  console.log("Writing to DB...");
  await writeOctreeNodesWithRootLayers(tree, rootLayers);

  console.log("Done! Octree rebuilt with additive LOD positions.");
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
