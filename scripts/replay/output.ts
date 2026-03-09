import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@slopism/db";
import type { HistoryNode } from "./history.ts";

const DEFAULT_OUTPUT_PATH = "tmp/replay-positions.json";
const CHUNK_SIZE = 200;

type ReplayPositionRow = {
  sourceId: string;
  replayId: string;
  x: number;
  y: number;
  z: number;
};

async function fetchReplayPositionRows(
  sourceNodes: HistoryNode[],
  nodeIdMap: Map<string, string>,
): Promise<ReplayPositionRow[]> {
  const pairs = sourceNodes
    .map((node) => {
      const replayId = nodeIdMap.get(node.id);
      return replayId ? { sourceId: node.id, replayId } : null;
    })
    .filter((entry): entry is { sourceId: string; replayId: string } => entry !== null);

  const rows: ReplayPositionRow[] = [];

  for (let index = 0; index < pairs.length; index += CHUNK_SIZE) {
    const chunk = pairs.slice(index, index + CHUNK_SIZE);
    const replayIds = chunk.map((entry) => entry.replayId);
    const nodes = await prisma.node.findMany({
      where: { id: { in: replayIds } },
      select: {
        id: true,
        layoutX: true,
        layoutY: true,
        layoutZ: true,
      },
    });
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    for (const entry of chunk) {
      const node = nodeById.get(entry.replayId);
      if (
        !node
        || node.layoutX === null
        || node.layoutY === null
        || node.layoutZ === null
      ) {
        throw new Error(`Missing replay position for ${entry.sourceId} -> ${entry.replayId}`);
      }
      rows.push({
        sourceId: entry.sourceId,
        replayId: entry.replayId,
        x: node.layoutX,
        y: node.layoutY,
        z: node.layoutZ,
      });
    }
  }

  return rows;
}

export async function writeReplayPositions(
  sourceNodes: HistoryNode[],
  nodeIdMap: Map<string, string>,
  metadata: Record<string, unknown>,
): Promise<string> {
  const outputPath = path.resolve(process.cwd(), DEFAULT_OUTPUT_PATH);
  const rows = await fetchReplayPositionRows(sourceNodes, nodeIdMap);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(
    outputPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        ...metadata,
        positions: rows,
      },
      null,
      2,
    ),
    "utf8",
  );
  return outputPath;
}
