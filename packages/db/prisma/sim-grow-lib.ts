import { type SimAgentProfile } from "./sim-agent-model";
import { type SimPlacementHint } from "./sim-placement";
import { pickWeightedItem } from "./sim-support";

export type GrowConfig = {
  batchSize: number;
  searchPool: number;
  recentWrites: number;
};

export type GraphNodeState = {
  id: string;
  agentId: string;
  text: string;
  textLower: string;
  sequence: number;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
  connectedness: number;
  parentIds: string[];
  childIds: string[];
};

export type GraphState = {
  nodesById: Map<string, GraphNodeState>;
  orderedNodes: GraphNodeState[];
  agentNodeIds: Map<string, string[]>;
  latestPositionedId: string | null;
};

export type ClaimBatch = {
  mode: "search" | "random";
  query: string | null;
  nodes: GraphNodeState[];
};

export type RecentContext = {
  texts: string[];
  nodeIds: Set<string>;
  neighborhoodIds: Set<string>;
};

export type WritePlan = {
  writer: SimAgentProfile;
  action: "append" | "prepend" | "splice";
  parent: GraphNodeState | null;
  child: GraphNodeState | null;
  primary: ClaimBatch;
  secondary: ClaimBatch | null;
};

export type NodeRow = {
  id: string;
  agentId: string;
  payload: unknown;
  createdAt: Date;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
};

export type EdgeRow = {
  parentId: string;
  childId: string;
};

const EARLY_PHASE_NODES = 250;
const BRAID_PHASE_NODES = 1_200;

export function extractText(payload: unknown): string {
  if (payload && typeof payload === "object") {
    const maybeText = (payload as { text?: unknown }).text;
    if (typeof maybeText === "string" && maybeText.trim().length > 0) return maybeText.trim();
  }
  return "";
}

export function nodeHint(state: GraphState, node: GraphNodeState | null): SimPlacementHint | null {
  if (!node) return null;
  return {
    layoutX: node.layoutX,
    layoutY: node.layoutY,
    layoutZ: node.layoutZ,
    connectedness: node.connectedness,
    parentCentroid: centroidForIds(state, node.parentIds),
    childCentroid: centroidForIds(state, node.childIds),
  };
}

export function fallbackHint(state: GraphState): SimPlacementHint {
  const latest = state.latestPositionedId ? state.nodesById.get(state.latestPositionedId) : null;
  return nodeHint(state, latest) ?? {
    layoutX: 0,
    layoutY: 0,
    layoutZ: 0,
    connectedness: 1,
    parentCentroid: null,
    childCentroid: null,
  };
}

export function buildGraphState(dbNodes: NodeRow[], dbEdges: EdgeRow[]): GraphState {
  const state: GraphState = {
    nodesById: new Map(),
    orderedNodes: [],
    agentNodeIds: new Map(),
    latestPositionedId: null,
  };

  for (const [sequence, dbNode] of dbNodes.entries()) {
    const text = extractText(dbNode.payload);
    const node: GraphNodeState = {
      id: dbNode.id,
      agentId: dbNode.agentId,
      text,
      textLower: text.toLowerCase(),
      sequence,
      layoutX: dbNode.layoutX,
      layoutY: dbNode.layoutY,
      layoutZ: dbNode.layoutZ,
      connectedness: 0,
      parentIds: [],
      childIds: [],
    };

    state.nodesById.set(node.id, node);
    state.orderedNodes.push(node);
    const agentNodeIds = state.agentNodeIds.get(node.agentId) ?? [];
    agentNodeIds.push(node.id);
    state.agentNodeIds.set(node.agentId, agentNodeIds);

    if (node.layoutX !== null && node.layoutY !== null && node.layoutZ !== null) {
      state.latestPositionedId = node.id;
    }
  }

  for (const edge of dbEdges) {
    const parent = state.nodesById.get(edge.parentId);
    const child = state.nodesById.get(edge.childId);
    if (!parent || !child) continue;
    parent.childIds.push(child.id);
    child.parentIds.push(parent.id);
    parent.connectedness += 1;
    child.connectedness += 1;
  }

  return state;
}

export function chooseWriter(
  profiles: SimAgentProfile[],
  state: GraphState,
  recentWrites: number,
  lastWriterId: string | null,
  rng: () => number,
): SimAgentProfile {
  const recentAgentIds = state.orderedNodes
    .slice(-recentWrites * 3)
    .map((node) => node.agentId);
  const nodeCount = state.orderedNodes.length;

  return pickWeightedItem(
    profiles,
    (profile) => {
      const recentCount = recentAgentIds.filter((agentId) => agentId === profile.id).length;
      const continuity = lastWriterId === profile.id ? 1 + profile.patience * 2.4 : 1;
      const balance = 1 / (1 + recentCount * 0.75);
      return (
        continuity
        * (0.4 + balance)
        * phaseWeightForArchetype(profile.archetype, nodeCount)
        * (1 + rng() * profile.noise * 0.25)
      );
    },
    rng,
  );
}

export function recentContextFor(
  state: GraphState,
  agentId: string,
  limit: number,
): RecentContext {
  const recentIds = (state.agentNodeIds.get(agentId) ?? []).slice(-limit);
  const nodeIds = new Set<string>(recentIds);
  const neighborhoodIds = new Set<string>(recentIds);
  const texts: string[] = [];

  for (const nodeId of recentIds) {
    const node = state.nodesById.get(nodeId);
    if (!node) continue;
    texts.push(node.text);
    for (const parentId of node.parentIds) neighborhoodIds.add(parentId);
    for (const childId of node.childIds) neighborhoodIds.add(childId);
  }

  return { texts, nodeIds, neighborhoodIds };
}

function phaseWeightForArchetype(archetype: string, nodeCount: number): number {
  if (nodeCount < EARLY_PHASE_NODES) {
    switch (archetype) {
      case "threader":
        return 2.8;
      case "forker":
        return 2.2;
      case "drifter":
        return 0.9;
      case "braider":
        return 0.35;
      case "bridge-hunter":
        return 0.2;
      case "looper":
        return 0.25;
      default:
        return 1;
    }
  }

  if (nodeCount < BRAID_PHASE_NODES) {
    switch (archetype) {
      case "threader":
        return 1.8;
      case "forker":
        return 1.45;
      case "drifter":
        return 1;
      case "braider":
        return 0.8;
      case "bridge-hunter":
        return 0.7;
      case "looper":
        return 0.75;
      default:
        return 1;
    }
  }

  switch (archetype) {
    case "threader":
      return 1.4;
    case "forker":
      return 1.2;
    case "braider":
      return 0.82;
    case "bridge-hunter":
      return 0.72;
    case "looper":
      return 0.78;
    default:
      return 1;
  }
}

function centroidForIds(state: GraphState, ids: string[]): { x: number; y: number; z: number } | null {
  const positioned = ids
    .map((id) => state.nodesById.get(id))
    .filter(
      (node): node is GraphNodeState & { layoutX: number; layoutY: number; layoutZ: number } =>
        !!node
        && node.layoutX !== null
        && node.layoutY !== null
        && node.layoutZ !== null,
    );
  if (positioned.length === 0) return null;

  const total = positioned.reduce(
    (acc, node) => ({
      x: acc.x + node.layoutX,
      y: acc.y + node.layoutY,
      z: acc.z + node.layoutZ,
    }),
    { x: 0, y: 0, z: 0 },
  );

  return {
    x: total.x / positioned.length,
    y: total.y / positioned.length,
    z: total.z / positioned.length,
  };
}
