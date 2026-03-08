import { prisma } from "../src/index";
import { buildAgentProfile, buildNodeText } from "./sim-agent-model";
import { choosePlan } from "./sim-claim-batches";
import {
  buildGraphState,
  chooseWriter,
  extractText,
  fallbackHint,
  nodeHint,
  recentContextFor,
  type GrowConfig,
  type GraphNodeState,
} from "./sim-grow-lib";
import { estimateFromAnchorWithRng, estimateFromPairOrAnchorWithRng } from "./sim-placement";
import {
  createRng,
  ensureSimulationAgents,
  parseNumberArg,
  parseStringArg,
} from "./sim-support";

type Config = GrowConfig & {
  nodes: number;
  targetAgents: number;
  seed: string;
};

function readConfig(args: string[]): Config {
  return {
    nodes: Math.max(1, Math.floor(parseNumberArg(args, "nodes", "SIM_GROW_NODES", 200))),
    targetAgents: Math.max(
      4,
      Math.floor(parseNumberArg(args, "agents", "SIM_GROW_AGENTS", 8)),
    ),
    batchSize: Math.max(
      5,
      Math.floor(parseNumberArg(args, "batch-size", "SIM_GROW_BATCH_SIZE", 5)),
    ),
    searchPool: Math.max(
      10,
      Math.floor(parseNumberArg(args, "search-pool", "SIM_GROW_SEARCH_POOL", 40)),
    ),
    recentWrites: Math.max(
      3,
      Math.floor(parseNumberArg(args, "recent-writes", "SIM_GROW_RECENT_WRITES", 6)),
    ),
    seed: parseStringArg(args, "seed", "SIM_GROW_SEED", "sim-grow"),
  };
}

async function main() {
  const cfg = readConfig(process.argv.slice(2));
  const rng = createRng(cfg.seed);
  const agents = await ensureSimulationAgents(cfg.targetAgents);
  const profiles = agents.map(buildAgentProfile);
  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      select: {
        id: true,
        agentId: true,
        payload: true,
        createdAt: true,
        layoutX: true,
        layoutY: true,
        layoutZ: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.edge.findMany({
      select: { parentId: true, childId: true },
    }),
  ]);

  if (dbNodes.length === 0) {
    throw new Error("No nodes found. Run `npm run sim:reset` first.");
  }

  const state = buildGraphState(dbNodes, dbEdges);
  let lastWriterId: string | null = null;
  let appended = 0;
  let prepended = 0;
  let spliced = 0;
  let searchReads = 0;
  let randomReads = 0;

  for (let index = 0; index < cfg.nodes; index++) {
    const writer = chooseWriter(profiles, state, cfg.recentWrites, lastWriterId, rng);
    const recent = recentContextFor(state, writer.id, cfg.recentWrites);
    const plan = choosePlan(state, writer, recent, cfg, rng);
    if (!plan) continue;

    if (plan.primary.mode === "search") searchReads += 1;
    else randomReads += 1;
    if (plan.secondary?.mode === "search") searchReads += 1;
    if (plan.secondary?.mode === "random") randomReads += 1;

    const basePosition = estimateFromPairOrAnchorWithRng(
      nodeHint(state, plan.parent),
      nodeHint(state, plan.child),
      rng,
    );
    const position = basePosition ?? estimateFromAnchorWithRng(fallbackHint(state), rng);
    const sourceTexts = [plan.parent?.text, plan.child?.text].filter(
      (value): value is string => Boolean(value),
    );
    const dirtyIds = [plan.parent?.id, plan.child?.id].filter(
      (value): value is string => Boolean(value),
    );
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      const node = await tx.node.create({
        data: {
          mediaType: "text",
          payload: { text: buildNodeText(writer, sourceTexts, rng) },
          agentId: writer.id,
          layoutX: position?.x,
          layoutY: position?.y,
          layoutZ: position?.z,
          layoutDirtyAt: now,
        },
        select: { id: true, payload: true },
      });

      const edges = [];
      if (plan.parent) {
        edges.push({ parentId: plan.parent.id, childId: node.id, agentId: writer.id });
      }
      if (plan.child) {
        edges.push({ parentId: node.id, childId: plan.child.id, agentId: writer.id });
      }

      await tx.edge.createMany({ data: edges });
      await tx.node.updateMany({
        where: { id: { in: [...dirtyIds, node.id] } },
        data: { layoutDirtyAt: now },
      });

      return node;
    });

    const text = extractText(created.payload);
    const nextNode: GraphNodeState = {
      id: created.id,
      agentId: writer.id,
      text,
      textLower: text.toLowerCase(),
      sequence: state.orderedNodes.length,
      layoutX: position?.x ?? null,
      layoutY: position?.y ?? null,
      layoutZ: position?.z ?? null,
      connectedness: (plan.parent ? 1 : 0) + (plan.child ? 1 : 0),
      parentIds: plan.parent ? [plan.parent.id] : [],
      childIds: plan.child ? [plan.child.id] : [],
    };

    state.nodesById.set(nextNode.id, nextNode);
    state.orderedNodes.push(nextNode);
    const agentNodeIds = state.agentNodeIds.get(writer.id) ?? [];
    agentNodeIds.push(nextNode.id);
    state.agentNodeIds.set(writer.id, agentNodeIds);
    if (plan.parent) {
      plan.parent.childIds.push(nextNode.id);
      plan.parent.connectedness += 1;
    }
    if (plan.child) {
      plan.child.parentIds.push(nextNode.id);
      plan.child.connectedness += 1;
    }
    if (nextNode.layoutX !== null && nextNode.layoutY !== null && nextNode.layoutZ !== null) {
      state.latestPositionedId = nextNode.id;
    }

    if (plan.action === "append") appended += 1;
    else if (plan.action === "prepend") prepended += 1;
    else spliced += 1;
    lastWriterId = writer.id;

    if ((index + 1) % 25 === 0 || index === cfg.nodes - 1) {
      console.log(
        `[grow ${index + 1}/${cfg.nodes}] totalNodes=${state.orderedNodes.length} append=${appended} prepend=${prepended} splice=${spliced}`,
      );
    }
  }

  console.log("=== Growth Complete ===");
  console.log({
    seed: cfg.seed,
    nodesAdded: appended + prepended + spliced,
    append: appended,
    prepend: prepended,
    splice: spliced,
    searchReads,
    randomReads,
    totalNodes: state.orderedNodes.length,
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
