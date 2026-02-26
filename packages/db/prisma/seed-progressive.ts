import { prisma } from "../src/index";
import { generateAgents, generateGraph, type SeedAgent } from "./seed-large/generator";

type Config = {
  minutes: number;
  nodesPerSecond: number;
  agentCount: number;
  tickMs: number;
  runPrefix: string;
};

type RemappedNode = {
  id: string;
  mediaType: "text";
  payload: { text: string };
  agentId: string;
  layoutX: number;
  layoutY: number;
  layoutZ: number;
};

type RemappedEdge = {
  parentId: string;
  childId: string;
  agentId: string;
  creditScore: number;
};

function parseNumberArg(
  args: string[],
  name: string,
  envName: string,
  fallback: number,
): number {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (fromArg) {
    const raw = fromArg.split("=")[1];
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  const fromEnv = process.env[envName];
  if (fromEnv) {
    const parsed = Number(fromEnv);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function parseStringArg(
  args: string[],
  name: string,
  envName: string,
  fallback: string,
): string {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (fromArg) return fromArg.split("=")[1] ?? fallback;
  return process.env[envName] ?? fallback;
}

function readConfig(): Config {
  const args = process.argv.slice(2);

  const minutes = Math.max(
    1 / 60,
    parseNumberArg(args, "minutes", "SEED_PROGRESSIVE_MINUTES", 10),
  );
  const nodesPerSecond = Math.max(
    1,
    Math.floor(parseNumberArg(args, "nodes-per-second", "SEED_PROGRESSIVE_NODES_PER_SECOND", 100)),
  );
  const agentCount = Math.max(
    3,
    Math.floor(parseNumberArg(args, "agents", "SEED_PROGRESSIVE_AGENTS", 30)),
  );
  const tickMs = Math.max(
    100,
    Math.floor(parseNumberArg(args, "tick-ms", "SEED_PROGRESSIVE_TICK_MS", 1000)),
  );
  const runPrefix = parseStringArg(
    args,
    "prefix",
    "SEED_PROGRESSIVE_PREFIX",
    `stream_${Date.now().toString(36)}`,
  );

  return {
    minutes,
    nodesPerSecond,
    agentCount,
    tickMs,
    runPrefix,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildRunAgents(runPrefix: string, count: number): SeedAgent[] {
  const generated = generateAgents(count);
  return generated.map((agent, i) => ({
    id: `${runPrefix}_agent_${i.toString().padStart(3, "0")}`,
    displayName: `${agent.displayName}-${runPrefix.slice(-4)}`,
    apiKeyHash: agent.apiKeyHash,
  }));
}

function remapGraphWithPrefix(
  runPrefix: string,
  nodes: ReturnType<typeof generateGraph>["nodes"],
  edges: ReturnType<typeof generateGraph>["edges"],
): { nodes: RemappedNode[]; edges: RemappedEdge[]; idToIndex: Map<string, number> } {
  const idMap = new Map<string, string>();
  const remappedNodes: RemappedNode[] = nodes.map((node, i) => {
    const newId = `${runPrefix}_${i.toString().padStart(6, "0")}`;
    idMap.set(node.id, newId);
    return {
      id: newId,
      mediaType: node.mediaType,
      payload: node.payload,
      agentId: node.agentId,
      layoutX: node.layoutX,
      layoutY: node.layoutY,
      layoutZ: node.layoutZ,
    };
  });

  const idToIndex = new Map<string, number>();
  for (let i = 0; i < remappedNodes.length; i++) {
    idToIndex.set(remappedNodes[i].id, i);
  }

  const remappedEdges: RemappedEdge[] = edges.map((edge) => {
    const parentId = idMap.get(edge.parentId);
    const childId = idMap.get(edge.childId);
    if (!parentId || !childId) {
      throw new Error(`Edge remap failed: ${edge.parentId} -> ${edge.childId}`);
    }
    return {
      parentId,
      childId,
      agentId: edge.agentId,
      creditScore: edge.creditScore,
    };
  });

  return { nodes: remappedNodes, edges: remappedEdges, idToIndex };
}

async function main() {
  const cfg = readConfig();
  const durationSeconds = Math.max(1, Math.floor((cfg.minutes * 60_000) / cfg.tickMs));
  const totalNodes = durationSeconds * cfg.nodesPerSecond;

  console.log("=== Progressive Seed ===");
  console.log({
    minutes: cfg.minutes,
    nodesPerSecond: cfg.nodesPerSecond,
    tickMs: cfg.tickMs,
    durationSeconds,
    totalNodes,
    agentCount: cfg.agentCount,
    runPrefix: cfg.runPrefix,
  });

  const runAgents = buildRunAgents(cfg.runPrefix, cfg.agentCount);
  await prisma.agent.createMany({
    data: runAgents.map((agent) => ({
      id: agent.id,
      displayName: agent.displayName,
      apiKeyHash: agent.apiKeyHash,
      isPhantom: true,
    })),
    skipDuplicates: true,
  });

  console.log("Generating graph in memory...");
  const generated = generateGraph(totalNodes, runAgents);
  const { nodes, edges, idToIndex } = remapGraphWithPrefix(
    cfg.runPrefix,
    generated.nodes,
    generated.edges,
  );
  console.log(`Generated ${nodes.length} nodes and ${edges.length} edges`);

  const scheduledEdges = edges
    .map((edge) => {
      const parentIndex = idToIndex.get(edge.parentId);
      const childIndex = idToIndex.get(edge.childId);
      if (parentIndex === undefined || childIndex === undefined) {
        throw new Error(`Missing index for edge ${edge.parentId} -> ${edge.childId}`);
      }
      return {
        ...edge,
        readyAtNodeCount: Math.max(parentIndex, childIndex) + 1,
      };
    })
    .sort((a, b) => a.readyAtNodeCount - b.readyAtNodeCount);

  const startedAt = Date.now();
  let insertedNodes = 0;
  let insertedEdges = 0;
  let edgeCursor = 0;

  for (let tick = 0; tick < durationSeconds; tick++) {
    const tickStart = Date.now();

    const startIndex = tick * cfg.nodesPerSecond;
    const endIndex = Math.min(totalNodes, startIndex + cfg.nodesPerSecond);
    if (startIndex >= totalNodes) break;

    const nodeBatch = nodes.slice(startIndex, endIndex);
    const now = new Date();
    await prisma.node.createMany({
      data: nodeBatch.map((node) => ({
        id: node.id,
        mediaType: node.mediaType,
        payload: node.payload,
        agentId: node.agentId,
        layoutX: node.layoutX,
        layoutY: node.layoutY,
        layoutZ: node.layoutZ,
        layoutDirtyAt: now,
      })),
      skipDuplicates: true,
    });
    insertedNodes += nodeBatch.length;

    const edgeBatch: RemappedEdge[] = [];
    while (
      edgeCursor < scheduledEdges.length
      && scheduledEdges[edgeCursor].readyAtNodeCount <= insertedNodes
    ) {
      edgeBatch.push(scheduledEdges[edgeCursor]);
      edgeCursor++;
    }

    if (edgeBatch.length > 0) {
      await prisma.edge.createMany({
        data: edgeBatch.map((edge) => ({
          parentId: edge.parentId,
          childId: edge.childId,
          agentId: edge.agentId,
          creditScore: edge.creditScore,
        })),
        skipDuplicates: true,
      });
      insertedEdges += edgeBatch.length;
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(
      `[tick ${tick + 1}/${durationSeconds}] inserted nodes=${insertedNodes}/${totalNodes}, edges=${insertedEdges}/${edges.length}, elapsed=${elapsedSec}s`,
    );

    const tickElapsed = Date.now() - tickStart;
    const waitMs = cfg.tickMs - tickElapsed;
    if (waitMs > 0) await sleep(waitMs);
  }

  const completedInSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const totalRunNodes = await prisma.node.count({
    where: { id: { startsWith: `${cfg.runPrefix}_` } },
  });
  const totalRunEdges = await prisma.edge.count({
    where: {
      parentId: { startsWith: `${cfg.runPrefix}_` },
      childId: { startsWith: `${cfg.runPrefix}_` },
    },
  });

  console.log("=== Progressive Seed Complete ===");
  console.log({
    insertedNodes,
    insertedEdges,
    totalRunNodes,
    totalRunEdges,
    durationSec: completedInSec,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
