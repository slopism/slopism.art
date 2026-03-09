import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "./plugins/db.js";
import { rebuildOctreeFromCurrentPositions } from "./replay-helpers.js";

const CHUNK_SIZE = 200;

type ReplayPositionEntry = {
  sourceId: string;
  x: number;
  y: number;
  z: number;
};

function parseStringArg(args: string[], name: string): string | null {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return null;
  return fromArg.slice(name.length + 3);
}

async function main() {
  const args = process.argv.slice(2);
  const inputPath = parseStringArg(args, "input")
    ?? path.resolve(process.cwd(), "tmp/replay-positions.json");
  const parsed = JSON.parse(await fs.readFile(inputPath, "utf8")) as {
    positions?: ReplayPositionEntry[];
  };
  const positions = parsed.positions ?? [];
  if (positions.length === 0) {
    throw new Error(`No replay positions found in ${inputPath}`);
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
    const now = new Date();
    await prisma.$transaction(
      chunk.map((entry) =>
        prisma.node.update({
          where: { id: entry.sourceId },
          data: {
            layoutX: entry.x,
            layoutY: entry.y,
            layoutZ: entry.z,
            layoutUpdatedAt: now,
          },
        })),
    );
  }

  const rebuiltOctreeForNodes = await rebuildOctreeFromCurrentPositions();
  console.log(
    JSON.stringify(
      {
        inputPath,
        appliedPositions: positions.length,
        rebuiltOctreeForNodes,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
