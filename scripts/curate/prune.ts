/**
 * Phase 4+5: Spatially-aware pruning + execution.
 * Groups nodes by cluster, applies density-aware pruning rates,
 * respects protection rules, then soft-deletes via prunedAt.
 */
import { prisma } from "@slopism/db";
import type { NodeRetention } from "./retention";
import type { ChainScore } from "./judge";
import type { SampledChain } from "./sample";

export type ClusterPruneStats = {
  clusterId: string | null;
  totalNodes: number;
  prunedNodes: number;
  protectedNodes: number;
  pruneRate: number;
  density: number;
};

export type PruneReport = {
  totalNodes: number;
  prunedCount: number;
  survivingCount: number;
  protectedCount: number;
  clusterStats: ClusterPruneStats[];
  topChainsSurviving: number;
  topChainsTotal: number;
};

type PruneConfig = {
  targetPruneRate: number;
  denseClusterPruneRate: number;
  sparseClusterPruneRate: number;
  /** Clusters with node count above this percentile are "dense" */
  densityPercentile: number;
  /** In dense clusters, only protect APs that would disconnect components > this size */
  apMinComponentSize: number;
};

const DEFAULT_CONFIG: PruneConfig = {
  targetPruneRate: 0.65,
  denseClusterPruneRate: 0.88,
  sparseClusterPruneRate: 0.12,
  densityPercentile: 0.8,
  apMinComponentSize: 15,
};

/**
 * Compute cluster compactness: nodes / (bounding sphere radius^3).
 * More meaningful than bounding box volume for 3D layouts.
 */
function clusterCompactness(
  positions: [number, number, number][],
): number {
  if (positions.length < 2) return 0;

  // Centroid
  let cx = 0, cy = 0, cz = 0;
  for (const [x, y, z] of positions) { cx += x; cy += y; cz += z; }
  cx /= positions.length; cy /= positions.length; cz /= positions.length;

  // Mean distance from centroid (more robust than bounding volume)
  let totalDist = 0;
  for (const [x, y, z] of positions) {
    totalDist += Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2);
  }
  const meanDist = totalDist / positions.length;

  // Compactness: more nodes packed into smaller mean radius = denser
  return meanDist > 0 ? positions.length / (meanDist ** 2) : 0;
}

/**
 * Compute the prune set: which nodes to soft-delete.
 * Uses relative density: clusters above the density percentile get
 * the dense prune rate, others get the sparse rate. This naturally
 * identifies the big core cluster for aggressive pruning.
 */
export function computePruneSet(
  retention: Map<string, NodeRetention>,
  nodePositions: Map<string, [number, number, number]>,
  config: PruneConfig = DEFAULT_CONFIG,
): {
  pruneIds: Set<string>;
  report: PruneReport;
} {
  // Group nodes by cluster
  const clusters = new Map<string, NodeRetention[]>();
  for (const node of retention.values()) {
    const key = node.clusterId ?? "__unclustered__";
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key)!.push(node);
  }

  // Compute compactness for each cluster
  const clusterInfo = new Map<string, { nodes: NodeRetention[]; compactness: number }>();
  for (const [clusterId, nodes] of clusters) {
    const positions = nodes
      .map((n) => nodePositions.get(n.id))
      .filter((p): p is [number, number, number] => p !== undefined);
    const compactness = clusterCompactness(positions);
    clusterInfo.set(clusterId, { nodes, compactness });
  }

  // Determine which clusters form the "dense core" vs "branches".
  // Use natural gap detection: sort by densityScore, find the biggest gap.
  // Clusters above the gap are the core blob; below are branches/tendrils.
  const clustersByDensity = [...clusterInfo.entries()]
    .filter(([, c]) => c.nodes.length >= 5)
    .map(([id, c]) => ({ id, densityScore: c.compactness * c.nodes.length, nodes: c.nodes.length }))
    .sort((a, b) => a.densityScore - b.densityScore);

  // Find the lowest significant multiplicative gap (>5x) in the top 50%.
  // This separates branches (density ~0.5-0.9) from the core blob (density 13+).
  let densityThreshold = 0;
  const startIdx = Math.floor(clustersByDensity.length * 0.5);
  let bestGapRatio = 1;
  for (let i = startIdx; i < clustersByDensity.length - 1; i++) {
    const ratio = clustersByDensity[i + 1].densityScore / (clustersByDensity[i].densityScore || 0.001);
    if (ratio > 5 && (densityThreshold === 0 || clustersByDensity[i].densityScore < densityThreshold)) {
      // Use the lowest significant gap to catch all dense clusters
      bestGapRatio = ratio;
      densityThreshold = (clustersByDensity[i].densityScore + clustersByDensity[i + 1].densityScore) / 2;
    }
  }

  const denseClusterIds = new Set(
    clustersByDensity.filter((c) => c.densityScore > densityThreshold).map((c) => c.id),
  );
  console.log(`Density threshold: ${densityThreshold.toFixed(2)} (gap ratio: ${bestGapRatio.toFixed(1)}x)`);
  console.log(`Dense clusters: ${denseClusterIds.size} (${[...denseClusterIds].map((id) => {
    const info = clusterInfo.get(id);
    return `${id.slice(0, 8)}:${info?.nodes.length ?? 0}`;
  }).join(", ")})`);

  const pruneIds = new Set<string>();
  const clusterStats: ClusterPruneStats[] = [];
  let totalProtected = 0;

  for (const [clusterId, { nodes, compactness }] of clusterInfo) {
    const densityScore = compactness * nodes.length;
    const isDense = denseClusterIds.has(clusterId);
    const clusterPruneRate = isDense
      ? config.denseClusterPruneRate
      : config.sparseClusterPruneRate;

    // Sort by retention composite (lowest first = prune first)
    const sorted = [...nodes].sort((a, b) => a.composite - b.composite);

    const targetPrune = Math.floor(sorted.length * clusterPruneRate);
    let pruned = 0;
    let protectedCount = 0;

    for (const node of sorted) {
      if (pruned >= targetPrune) break;

      // Always protect genesis and top-chain nodes
      if (node.inTopChain || node.isGenesis) {
        protectedCount++;
        continue;
      }

      // In dense clusters, only protect APs that guard large components.
      // In sparse clusters (branches), protect all APs.
      if (node.isArticulationPoint) {
        if (isDense && node.apMinComponentSize < config.apMinComponentSize) {
          // Small AP in dense cluster — safe to prune, redundant connectivity
        } else {
          protectedCount++;
          continue;
        }
      }

      pruneIds.add(node.id);
      pruned++;
    }

    totalProtected += protectedCount;

    clusterStats.push({
      clusterId: clusterId === "__unclustered__" ? null : clusterId,
      totalNodes: nodes.length,
      prunedNodes: pruned,
      protectedNodes: protectedCount,
      pruneRate: nodes.length > 0 ? pruned / nodes.length : 0,
      density: densityScore,
    });
  }

  // Count how many top chains survive fully
  const topChainNodes = new Set<string>();
  const allTopChain = [...retention.values()].filter((n) => n.inTopChain);
  for (const n of allTopChain) topChainNodes.add(n.id);
  const topChainsSurviving = allTopChain.filter((n) => !pruneIds.has(n.id)).length;

  const report: PruneReport = {
    totalNodes: retention.size,
    prunedCount: pruneIds.size,
    survivingCount: retention.size - pruneIds.size,
    protectedCount: totalProtected,
    clusterStats: clusterStats.sort((a, b) => b.totalNodes - a.totalNodes),
    topChainsSurviving: topChainsSurviving,
    topChainsTotal: topChainNodes.size,
  };

  return { pruneIds, report };
}

/**
 * Print a human-readable prune report.
 */
export function printReport(report: PruneReport): void {
  console.log("\n=== PRUNE REPORT ===");
  console.log(`Total nodes: ${report.totalNodes}`);
  console.log(`Pruning: ${report.prunedCount} (${((report.prunedCount / report.totalNodes) * 100).toFixed(1)}%)`);
  console.log(`Surviving: ${report.survivingCount}`);
  console.log(`Protected: ${report.protectedCount}`);
  console.log(`Top chain nodes surviving: ${report.topChainsSurviving}/${report.topChainsTotal}`);

  console.log("\nPer-cluster breakdown (top 20 by size):");
  console.log("  Cluster  | Nodes | Pruned | Protected | Rate  | Density");
  console.log("  " + "-".repeat(65));

  for (const cs of report.clusterStats.slice(0, 20)) {
    const cid = cs.clusterId ? cs.clusterId.slice(0, 8) : "(none)";
    const rateStr = `${(cs.pruneRate * 100).toFixed(0)}%`;
    console.log(
      `  ${cid.padEnd(10)} | ${String(cs.totalNodes).padStart(5)} | ${String(cs.prunedNodes).padStart(6)} | ${String(cs.protectedNodes).padStart(9)} | ${rateStr.padStart(5)} | ${cs.density.toFixed(1)}`
    );
  }

  if (report.clusterStats.length > 20) {
    console.log(`  ... and ${report.clusterStats.length - 20} more clusters`);
  }
}

/**
 * Execute the prune: set prunedAt on all nodes in pruneIds.
 * Also invalidate chains that reference pruned nodes.
 */
export async function executePrune(pruneIds: Set<string>): Promise<void> {
  if (pruneIds.size === 0) {
    console.log("Nothing to prune.");
    return;
  }

  const pruneArray = [...pruneIds];
  const now = new Date();
  const BATCH = 1000;

  console.log(`\nSoft-deleting ${pruneArray.length} nodes...`);

  // Batch update nodes
  for (let i = 0; i < pruneArray.length; i += BATCH) {
    const batch = pruneArray.slice(i, i + BATCH);
    await prisma.node.updateMany({
      where: { id: { in: batch } },
      data: { prunedAt: now },
    });
    if ((i + BATCH) % 5000 === 0 || i + BATCH >= pruneArray.length) {
      console.log(`  Pruned ${Math.min(i + BATCH, pruneArray.length)}/${pruneArray.length} nodes`);
    }
  }

  // Invalidate chains that reference pruned nodes
  console.log("Invalidating chains with pruned nodes...");
  const affectedChains = await prisma.chainNode.findMany({
    where: { nodeId: { in: pruneArray } },
    select: { chainId: true },
    distinct: ["chainId"],
  });

  const chainIds = affectedChains.map((cn) => cn.chainId);
  if (chainIds.length > 0) {
    await prisma.chain.updateMany({
      where: { id: { in: chainIds } },
      data: { invalidatedAt: now },
    });
    console.log(`  Invalidated ${chainIds.length} chains`);
  }

  console.log("Prune complete.");
}

/**
 * Undo all pruning.
 */
export async function undoPrune(): Promise<number> {
  const result = await prisma.node.updateMany({
    where: { prunedAt: { not: null } },
    data: { prunedAt: null },
  });

  await prisma.chain.updateMany({
    where: { invalidatedAt: { not: null } },
    data: { invalidatedAt: null },
  });

  console.log(`Restored ${result.count} nodes`);
  return result.count;
}
