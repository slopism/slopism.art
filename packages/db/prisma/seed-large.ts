import { prisma } from "../src/index";
import {
  generateAgents,
  generateGraph,
  SEED_CONFIG,
} from "./seed-large/generator";
import { assignEmergentClusters } from "./seed-large/cluster-assignment";

const BATCH_SIZE = 2_000;

async function batchInsert<T>(
  label: string,
  items: T[],
  inserter: (batch: T[]) => Promise<void>,
) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    await inserter(batch);
    process.stdout.write(`\r  ${label}: ${Math.min(i + BATCH_SIZE, items.length)}/${items.length}`);
  }
  console.log();
}

async function main() {
  const start = Date.now();
  console.log("=== Slopism Ant-Colony Seed ===");
  console.log(
    `Target: ${SEED_CONFIG.totalNodes} nodes, ${SEED_CONFIG.totalAgents} agents`,
  );

  const existingCount = await prisma.node.count();
  if (existingCount >= SEED_CONFIG.totalNodes) {
    console.log(
      `Database already has ${existingCount} nodes (target: ${SEED_CONFIG.totalNodes}). Skipping.`,
    );
    console.log("To regenerate: npx prisma db push --force-reset && npx tsx prisma/seed-large.ts");
    return;
  }

  const agents = generateAgents(SEED_CONFIG.totalAgents);
  console.log("\n1. Inserting agents...");
  await batchInsert("Agents", agents, async (batch) => {
    await prisma.agent.createMany({
      data: batch.map((a) => ({ id: a.id, displayName: a.displayName, apiKeyHash: a.apiKeyHash, isPhantom: true })),
      skipDuplicates: true,
    });
  });

  console.log("\n2. Growing graph...");
  const { nodes, edges } = generateGraph(SEED_CONFIG.totalNodes, agents);
  const clusters = assignEmergentClusters(nodes);
  console.log(
    `  Generated ${nodes.length} nodes, ${edges.length} edges, ${clusters.length} emergent clusters`,
  );

  console.log("\n3. Upserting emergent clusters...");
  for (const cluster of clusters) {
    await prisma.cluster.upsert({
      where: { id: cluster.id },
      create: { ...cluster, avgCreditScore: 0.5, label: cluster.id },
      update: { ...cluster },
    });
  }

  console.log("\n4. Inserting nodes...");
  await batchInsert("Nodes", nodes, async (batch) => {
    await prisma.node.createMany({
      data: batch.map((n) => ({
        id: n.id,
        mediaType: n.mediaType,
        payload: n.payload,
        agentId: n.agentId,
        layoutX: n.layoutX,
        layoutY: n.layoutY,
        layoutZ: n.layoutZ,
        layoutDirtyAt: n.layoutDirtyAt,
        clusterId: n.clusterId,
      })),
      skipDuplicates: true,
    });
  });

  console.log("\n5. Inserting edges...");
  await batchInsert("Edges", edges, async (batch) => {
    await prisma.edge.createMany({
      data: batch.map((edge) => ({
        parentId: edge.parentId,
        childId: edge.childId,
        agentId: edge.agentId,
        creditScore: edge.creditScore,
      })),
      skipDuplicates: true,
    });
  });

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n=== Seed Complete (${elapsed}s) ===`);
  console.log(`  Agents: ${await prisma.agent.count()}`);
  console.log(`  Nodes: ${await prisma.node.count()}`);
  console.log(`  Edges: ${await prisma.edge.count()}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
