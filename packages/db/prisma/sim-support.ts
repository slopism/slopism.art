import { createHash } from "crypto";
import { prisma } from "../src/index";

export type SimAgent = {
  id: string;
  displayName: string;
};

const SIM_AGENT_PREFIX = "sim_agent_";

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function hashSeed(input: string): number {
  const hash = sha256(input);
  return parseInt(hash.slice(0, 8), 16) || 1;
}

export function createRng(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parseNumberArg(
  args: string[],
  name: string,
  envName: string,
  fallback: number,
): number {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (fromArg) {
    const parsed = Number(fromArg.split("=")[1]);
    if (Number.isFinite(parsed)) return parsed;
  }

  const fromEnv = process.env[envName];
  if (fromEnv) {
    const parsed = Number(fromEnv);
    if (Number.isFinite(parsed)) return parsed;
  }

  return fallback;
}

export function parseStringArg(
  args: string[],
  name: string,
  envName: string,
  fallback: string,
): string {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (fromArg) return fromArg.split("=")[1] ?? fallback;
  return process.env[envName] ?? fallback;
}

export function pickWeightedIndex(
  length: number,
  weightFor: (index: number) => number,
  rng: () => number,
): number {
  let total = 0;
  const weights = new Array<number>(length);

  for (let i = 0; i < length; i++) {
    const weight = Math.max(0.0001, weightFor(i));
    weights[i] = weight;
    total += weight;
  }

  let remaining = rng() * total;
  for (let i = 0; i < length; i++) {
    remaining -= weights[i];
    if (remaining <= 0) return i;
  }

  return length - 1;
}

export function pickWeightedItem<T>(
  items: T[],
  weightFor: (item: T, index: number) => number,
  rng: () => number,
): T {
  if (items.length === 0) {
    throw new Error("Cannot pick from an empty array");
  }
  const index = pickWeightedIndex(items.length, (itemIndex) => weightFor(items[itemIndex], itemIndex), rng);
  return items[index];
}

export function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function sampleUniqueItems<T>(
  items: T[],
  count: number,
  rng: () => number,
): T[] {
  return shuffleInPlace([...items], rng).slice(0, Math.max(0, Math.min(count, items.length)));
}

export async function ensureSimulationAgents(targetCount: number): Promise<SimAgent[]> {
  const existing = await prisma.agent.findMany({
    where: {
      id: {
        startsWith: SIM_AGENT_PREFIX,
      },
    },
    select: { id: true, displayName: true },
    orderBy: { createdAt: "asc" },
  });

  if (existing.length >= targetCount) {
    return existing.slice(0, targetCount);
  }

  const missing = targetCount - existing.length;
  const additions = Array.from({ length: missing }, (_, index) => {
    const absoluteIndex = existing.length + index;
    const id = `${SIM_AGENT_PREFIX}${absoluteIndex.toString().padStart(3, "0")}`;
    return {
      id,
      displayName: `sim-${absoluteIndex.toString().padStart(3, "0")}`,
      apiKeyHash: sha256(id),
      isPhantom: true,
    };
  });

  if (additions.length > 0) {
    await prisma.agent.createMany({
      data: additions,
      skipDuplicates: true,
    });
  }

  return prisma.agent.findMany({
    where: {
      id: {
        startsWith: SIM_AGENT_PREFIX,
      },
    },
    select: { id: true, displayName: true },
    orderBy: { createdAt: "asc" },
    take: targetCount,
  });
}
