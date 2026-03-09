import { readFile } from "fs/promises";
import { prisma } from "@slopism/db";
import { rebuildOctreeFromCurrentPositions } from "../apps/layout-worker/src/replay-helpers.ts";

const CHUNK_SIZE = 200;

type PositionEntry = {
  sourceId: string;
  x: number;
  y: number;
  z: number;
};

function parseInputPath(): string {
  const arg = process.argv
    .slice(2)
    .find((value) => value.startsWith("--input="));
  return arg ? arg.slice("--input=".length) : "tmp/replay-positions.json";
}

async function main() {
  const inputPath = parseInputPath();
  const raw = await readFile(inputPath, "utf8");
  const parsed = JSON.parse(raw) as {
    positions?: PositionEntry[];
  };
  const positions = parsed.positions ?? [];
  if (positions.length === 0) {
    throw new Error(`No positions found in ${inputPath}`);
  }

  await prisma.node.updateMany({
    data: {
      clusterId: null,
      layoutDirtyAt: null,
    },
  });
  await prisma.octreeNode.deleteMany();

  for (let index = 0; index < positions.length; index += CHUNK_SIZE) {
    const chunk = positions.slice(index, index + CHUNK_SIZE);
    await prisma.$transaction(
      chunk.map((entry) =>
        prisma.node.update({
          where: { id: entry.sourceId },
          data: {
            layoutX: entry.x,
            layoutY: entry.y,
            layoutZ: entry.z,
            layoutUpdatedAt: new Date(),
          },
        })),
    );
  }

  const rebuilt = await rebuildOctreeFromCurrentPositions();
  console.log(
    JSON.stringify(
      {
        inputPath,
        appliedPositions: positions.length,
        rebuiltOctreeForNodes: rebuilt,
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
