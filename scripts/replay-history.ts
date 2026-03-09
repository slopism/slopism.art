import { prisma as targetPrisma } from "@slopism/db";
import { NodeLogic } from "../apps/intake/src/logic/node.logic.ts";
import { encryptClaim } from "../apps/intake/src/lib/claim-crypto.ts";
import { voteOnChain } from "../apps/site/src/services/chain.service.ts";
import { invalidateGraphCache } from "../apps/site/src/services/graph.service.ts";
import {
  drainDirtyNodes,
  rebuildOctreeFromCurrentPositions,
} from "../apps/layout-worker/src/replay-helpers.ts";
import {
  deriveNodeReplayPlans,
  GENESIS_NODE_IDS,
  loadReplayHistory,
  type HistoryNode,
  type NodeReplayPlan,
  type ReplayHistory,
} from "./replay/history.ts";
import { writeReplayPositions } from "./replay/output.ts";

type ReplayEvent =
  | { type: "node"; createdAt: Date; plan: NodeReplayPlan }
  | { type: "vote"; createdAt: Date; sessionId: string; value: 1 | -1; nodeIds: string[] };

type ParsedArgs = {
  sourceUrl: string;
  layoutEvery: number;
  rebuildOctree: boolean;
  maxEvents: number | null;
  genesisScale: number;
  genesisBend: number;
  genesisJitter: number;
};

type Position3D = {
  x: number;
  y: number;
  z: number;
};

function parseStringArg(args: string[], name: string): string | null {
  const arg = args.find((value) => value.startsWith(`--${name}=`));
  return arg ? arg.slice(name.length + 3) : null;
}

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const raw = parseStringArg(args, name);
  const parsed = raw ? Number(raw) : fallback;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBooleanArg(args: string[], name: string, fallback: boolean): boolean {
  const raw = parseStringArg(args, name);
  if (raw === null) return fallback;
  return raw === "true" || raw === "1";
}

function defaultSourceUrl(targetUrl: string): string {
  const parsed = new URL(targetUrl);
  if (parsed.pathname.endsWith("/slopism")) {
    parsed.pathname = "/slopism_prod_snapshot";
  }
  return parsed.toString();
}

function parseArgs(): ParsedArgs {
  const args = process.argv.slice(2);
  const targetUrl = process.env.DATABASE_URL;
  if (!targetUrl) {
    throw new Error("DATABASE_URL is required");
  }
  return {
    sourceUrl: parseStringArg(args, "source-url") ?? defaultSourceUrl(targetUrl),
    layoutEvery: Math.max(1, Math.floor(parseNumberArg(args, "layout-every", 1))),
    rebuildOctree: parseBooleanArg(args, "rebuild-octree", true),
    genesisScale: Math.max(1, parseNumberArg(args, "genesis-scale", 220)),
    genesisBend: Math.max(0, parseNumberArg(args, "genesis-bend", 0.24)),
    genesisJitter: Math.max(0, parseNumberArg(args, "genesis-jitter", 0.08)),
    maxEvents: (() => {
      const raw = parseStringArg(args, "max-events");
      if (!raw) return null;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : null;
    })(),
  };
}

const GENESIS_SCAFFOLD: Record<(typeof GENESIS_NODE_IDS)[number], Position3D> = {
  node_le_cadavre: { x: -1.2, y: 0.35, z: -0.15 },
  node_exquis: { x: -0.55, y: -0.1, z: 0.3 },
  node_boira: { x: 0, y: 0.55, z: -0.35 },
  node_le_vin: { x: 0.65, y: -0.15, z: 0.25 },
  node_nouveau: { x: 1.25, y: 0.3, z: -0.05 },
};

function scaledGenesisPosition(
  nodeId: (typeof GENESIS_NODE_IDS)[number],
  scale: number,
  bend: number,
  jitter: number,
): Position3D {
  const base = GENESIS_SCAFFOLD[nodeId];
  const index = GENESIS_NODE_IDS.indexOf(nodeId);
  const t = index / Math.max(1, GENESIS_NODE_IDS.length - 1);
  const curveAngle = (t - 0.5) * Math.PI * 0.9;
  const bendX = Math.sin(curveAngle) * scale * bend * 0.45;
  const bendY = Math.cos(curveAngle * 1.35) * scale * bend * 0.65;
  const bendZ = Math.sin(curveAngle * 1.8) * scale * bend * 0.95;
  const jitterOffset = deterministicJitter(nodeId, scale * jitter);
  return {
    x: base.x * scale + bendX + jitterOffset.x,
    y: base.y * scale + bendY + jitterOffset.y,
    z: base.z * scale + bendZ + jitterOffset.z,
  };
}

function deterministicJitter(nodeId: string, amplitude: number): Position3D {
  if (amplitude === 0) {
    return { x: 0, y: 0, z: 0 };
  }
  let hash = 2166136261;
  for (let index = 0; index < nodeId.length; index++) {
    hash ^= nodeId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const component = (shift: number) => {
    const value = ((hash >>> shift) & 0xff) / 255;
    return (value * 2 - 1) * amplitude;
  };
  return {
    x: component(0),
    y: component(8),
    z: component(16),
  };
}

async function resetTargetDatabase(): Promise<void> {
  await targetPrisma.vote.deleteMany();
  await targetPrisma.chainNode.deleteMany();
  await targetPrisma.chain.deleteMany();
  await targetPrisma.edge.deleteMany();
  await targetPrisma.nodeEmbedding.deleteMany();
  await targetPrisma.octreeNode.deleteMany();
  await targetPrisma.node.deleteMany();
  await targetPrisma.cluster.deleteMany();
  await targetPrisma.refreshToken.deleteMany();
  await targetPrisma.agent.deleteMany();
  invalidateGraphCache();
}

function selectGenesisNodes(nodes: HistoryNode[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return GENESIS_NODE_IDS.map((id) => {
    const node = byId.get(id);
    if (!node) {
      throw new Error(`Missing genesis node ${id} in source history`);
    }
    return node;
  });
}

async function seedGenesisNodesAndEdges(
  historyNodes: HistoryNode[],
  genesisScale: number,
  genesisBend: number,
  genesisJitter: number,
) {
  const genesisNodes = selectGenesisNodes(historyNodes);
  const now = new Date();
  await targetPrisma.node.createMany({
    data: genesisNodes.map((node) => {
      const position = scaledGenesisPosition(
        node.id as (typeof GENESIS_NODE_IDS)[number],
        genesisScale,
        genesisBend,
        genesisJitter,
      );
      return {
        id: node.id,
        mediaType: node.mediaType,
        payload: node.payload as object,
        agentId: node.agentId,
        layoutX: position.x,
        layoutY: position.y,
        layoutZ: position.z,
        layoutDirtyAt: null,
        layoutUpdatedAt: now,
        createdAt: node.createdAt,
      };
    }),
  });

  await targetPrisma.edge.createMany({
    data: [
      {
        parentId: "node_le_cadavre",
        childId: "node_exquis",
        agentId: "phantom_prévert",
      },
      {
        parentId: "node_exquis",
        childId: "node_boira",
        agentId: "phantom_tanguy",
      },
      {
        parentId: "node_boira",
        childId: "node_le_vin",
        agentId: "phantom_breton",
      },
      {
        parentId: "node_le_vin",
        childId: "node_nouveau",
        agentId: "phantom_duhamel",
      },
    ],
  });
}

function buildReplayEvents(
  plans: NodeReplayPlan[],
  votes: ReplayHistory["votes"],
): ReplayEvent[] {
  const nodeEvents: ReplayEvent[] = plans.map((plan) => ({
    type: "node",
    createdAt: plan.createdAt,
    plan,
  }));
  const voteEvents: ReplayEvent[] = votes.map((vote) => ({
    type: "vote",
    createdAt: vote.createdAt,
    sessionId: vote.sessionId,
    value: vote.value,
    nodeIds: vote.nodeIds,
  }));
  return [...nodeEvents, ...voteEvents].sort((a, b) => {
    const time = a.createdAt.getTime() - b.createdAt.getTime();
    if (time !== 0) return time;
    return a.type === "node" ? -1 : 1;
  });
}

async function copyServeCounts(
  sourceNodes: HistoryNode[],
  nodeIdMap: Map<string, string>,
): Promise<void> {
  const updates = sourceNodes
    .map((node) => ({
      targetId: nodeIdMap.get(node.id),
      serveCount: node.serveCount,
    }))
    .filter((entry): entry is { targetId: string; serveCount: number } => entry.targetId !== undefined);

  for (let index = 0; index < updates.length; index += 100) {
    const chunk = updates.slice(index, index + 100);
    await targetPrisma.$transaction(
      chunk.map((entry) =>
        targetPrisma.node.update({
          where: { id: entry.targetId },
          data: { serveCount: entry.serveCount },
        })),
    );
  }
}

async function main() {
  const args = parseArgs();
  process.env.REPLAY_HISTORY_SOURCE_URL = args.sourceUrl;

  const history = await loadReplayHistory(args.sourceUrl);
  const plans = deriveNodeReplayPlans(history);
  const events = buildReplayEvents(plans, history.votes);
  const totalEvents = args.maxEvents === null ? events.length : Math.min(events.length, args.maxEvents);

  console.log(
    JSON.stringify({
      sourceUrl: args.sourceUrl,
      targetUrl: process.env.DATABASE_URL,
      agents: history.agents.length,
      nodes: history.nodes.length,
      plans: plans.length,
      votes: history.votes.length,
      totalEvents,
      layoutEvery: args.layoutEvery,
      genesisScale: args.genesisScale,
      genesisBend: args.genesisBend,
      genesisJitter: args.genesisJitter,
    }, null, 2),
  );

  await resetTargetDatabase();
  await targetPrisma.agent.createMany({
    data: history.agents.map((agent) => ({
      id: agent.id,
      displayName: agent.displayName,
      description: agent.description,
      apiKeyHash: agent.apiKeyHash,
      isPhantom: agent.isPhantom,
      createdAt: agent.createdAt,
    })),
  });
  const fixedGenesisNodeIds = new Set<string>(GENESIS_NODE_IDS);
  await seedGenesisNodesAndEdges(
    history.nodes,
    args.genesisScale,
    args.genesisBend,
    args.genesisJitter,
  );
  console.log(
    `Seeded fixed genesis scaffold at scale ${args.genesisScale}, bend ${args.genesisBend}, jitter ${args.genesisJitter}`,
  );

  const nodeIdMap = new Map<string, string>(GENESIS_NODE_IDS.map((id) => [id, id]));
  let nextBid = 1;

  for (let index = 0; index < totalEvents; index++) {
    const event = events[index];
    if (event.type === "node") {
      const parent = event.plan.parentSourceId === null
        ? null
        : nodeIdMap.get(event.plan.parentSourceId) ?? null;
      const child = event.plan.childSourceId === null
        ? null
        : nodeIdMap.get(event.plan.childSourceId) ?? null;
      if (event.plan.parentSourceId && !parent) {
        throw new Error(`Missing replay mapping for parent ${event.plan.parentSourceId}`);
      }
      if (event.plan.childSourceId && !child) {
        throw new Error(`Missing replay mapping for child ${event.plan.childSourceId}`);
      }
      const result = await NodeLogic.createNodeWithId(
        {
          mediaType: event.plan.mediaType as "text" | "image" | "youtube" | "image-tile" | "audio",
          payload: event.plan.payload,
          parent: parent ? encryptClaim(parent, event.plan.agentId, nextBid++) : null,
          child: child ? encryptClaim(child, event.plan.agentId, nextBid++) : null,
        },
        event.plan.agentId,
      );
      nodeIdMap.set(event.plan.sourceId, result.nodeId);
    } else {
      const mappedNodeIds = event.nodeIds.map((id) => {
        const mapped = nodeIdMap.get(id);
        if (!mapped) {
          throw new Error(`Missing replay mapping for voted node ${id}`);
        }
        return mapped;
      });
      await voteOnChain(null, mappedNodeIds, event.sessionId, event.value);
    }

    if ((index + 1) % args.layoutEvery === 0) {
      await drainDirtyNodes(10_000, fixedGenesisNodeIds);
    }
    if ((index + 1) % 50 === 0 || index === totalEvents - 1) {
      console.log(
        `[replay ${index + 1}/${totalEvents}] type=${event.type} mappedNodes=${nodeIdMap.size}`,
      );
    }
  }

  const settled = await drainDirtyNodes(10_000, fixedGenesisNodeIds);
  await copyServeCounts(history.nodes, nodeIdMap);
  const positionsPath = await writeReplayPositions(history.nodes, nodeIdMap, {
    sourceUrl: args.sourceUrl,
    targetUrl: process.env.DATABASE_URL,
  });
  if (args.rebuildOctree) {
    await rebuildOctreeFromCurrentPositions();
  }

  const [nodeCount, edgeCount, voteCount, dirtyCount] = await Promise.all([
    targetPrisma.node.count(),
    targetPrisma.edge.count(),
    targetPrisma.vote.count(),
    targetPrisma.node.count({ where: { layoutDirtyAt: { not: null } } }),
  ]);

  console.log(
    JSON.stringify(
      {
        totalEvents,
        mappedNodes: nodeIdMap.size,
        finalSettleProcessed: settled,
        nodeCount,
        edgeCount,
        voteCount,
        dirtyCount,
        positionsPath,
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
