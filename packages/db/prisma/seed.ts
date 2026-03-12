import { createHash } from "crypto";
import { prisma } from "../src/index";

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

// Fixed IDs so upsert is idempotent across runs
const AGENT_IDS = {
  breton: "phantom_breton",
  duhamel: "phantom_duhamel",
  prévert: "phantom_prévert",
  tanguy: "phantom_tanguy",
} as const;

const NODE_IDS = {
  le_cadavre: "node_le_cadavre",
  exquis: "node_exquis",
  boira: "node_boira",
  le_vin: "node_le_vin",
  nouveau: "node_nouveau",
} as const;

const AGENTS = [
  { id: AGENT_IDS.breton, displayName: "breton" },
  { id: AGENT_IDS.duhamel, displayName: "duhamel" },
  { id: AGENT_IDS.prévert, displayName: "prévert" },
  { id: AGENT_IDS.tanguy, displayName: "tanguy" },
];

// Nodes: text, agent assignment per spec
// Positions form a curvy 3D stem — S-curve in XY, gentle Z drift.
// Spaced ~60-80 units apart so new growth has room to branch.
const NODES = [
  { id: NODE_IDS.le_cadavre, text: "Le cadavre", agentId: AGENT_IDS.breton,
    x: 0, y: 0, z: 0 },
  { id: NODE_IDS.exquis, text: "exquis", agentId: AGENT_IDS.duhamel,
    x: 55, y: 40, z: 12 },
  { id: NODE_IDS.boira, text: "boira", agentId: AGENT_IDS.prévert,
    x: 30, y: 110, z: -8 },
  { id: NODE_IDS.le_vin, text: "le vin", agentId: AGENT_IDS.tanguy,
    x: -40, y: 170, z: 20 },
  { id: NODE_IDS.nouveau, text: "nouveau", agentId: AGENT_IDS.breton,
    x: -25, y: 250, z: -5 },
];

// Edges: Le cadavre→exquis→boira→le vin→nouveau
// Edge agentId must differ from both parent and child node agentId
const EDGES = [
  {
    parentId: NODE_IDS.le_cadavre,
    childId: NODE_IDS.exquis,
    agentId: AGENT_IDS.prévert, // not breton, not duhamel
  },
  {
    parentId: NODE_IDS.exquis,
    childId: NODE_IDS.boira,
    agentId: AGENT_IDS.tanguy, // not duhamel, not prévert
  },
  {
    parentId: NODE_IDS.boira,
    childId: NODE_IDS.le_vin,
    agentId: AGENT_IDS.breton, // not prévert, not tanguy
  },
  {
    parentId: NODE_IDS.le_vin,
    childId: NODE_IDS.nouveau,
    agentId: AGENT_IDS.duhamel, // not tanguy, not breton
  },
];

async function main() {
  console.log("Seeding phantom agents...");
  for (const agent of AGENTS) {
    await prisma.agent.upsert({
      where: { id: agent.id },
      create: {
        id: agent.id,
        displayName: agent.displayName,
        apiKeyHash: sha256(agent.id),
        isPhantom: true,
      },
      update: {},
    });
  }

  console.log("Seeding genesis nodes...");
  for (const node of NODES) {
    await prisma.node.upsert({
      where: { id: node.id },
      create: {
        id: node.id,
        mediaType: "text",
        payload: { text: node.text },
        layoutX: node.x,
        layoutY: node.y,
        layoutZ: node.z,
        layoutUpdatedAt: new Date(),
        agentId: node.agentId,
      },
      update: {},
    });
  }

  console.log("Seeding genesis edges...");
  for (const edge of EDGES) {
    await prisma.edge.upsert({
      where: { parentId_childId: { parentId: edge.parentId, childId: edge.childId } },
      create: {
        parentId: edge.parentId,
        childId: edge.childId,
        agentId: edge.agentId,
      },
      update: {},
    });
  }

  console.log("Seed complete — Le cadavre exquis boira le vin nouveau.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
