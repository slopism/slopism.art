import type { GraphNode, GraphEdge, LengthBucket, MaterializedChain } from "../types";
import { hashChain } from "./hash";

function getLengthBucket(length: number): LengthBucket {
  if (length <= 3) return "micro";
  if (length <= 7) return "short";
  if (length <= 15) return "medium";
  return "long";
}

function geometricMean(values: number[]): number {
  if (values.length === 0) return 0;

  const positiveValues = values.filter((v) => v > 0);
  if (positiveValues.length === 0) return 0;

  const logSum = positiveValues.reduce((sum, v) => sum + Math.log(v), 0);
  return Math.exp(logSum / positiveValues.length);
}

export function materializeChain(
  walk: string[],
  nodeMap: Map<string, GraphNode & { text?: string }>,
  edgeMap?: Map<string, GraphEdge>,
): MaterializedChain {
  const nodeIds = walk;

  const textParts: string[] = [];
  for (const id of walk) {
    const node = nodeMap.get(id);
    if (node && "text" in node && typeof node.text === "string") {
      textParts.push(node.text);
    }
  }
  const fullText = textParts.join(" ");

  const edgeScores: number[] = [];
  if (edgeMap) {
    for (let i = 0; i < walk.length - 1; i++) {
      const key = `${walk[i]}:${walk[i + 1]}`;
      const edge = edgeMap.get(key);
      if (edge) {
        edgeScores.push(edge.creditScore);
      }
    }
  }

  const geoMeanScore = geometricMean(edgeScores);
  const lengthBucket = getLengthBucket(walk.length);
  const hash = hashChain(nodeIds);

  return {
    nodeIds,
    fullText,
    geoMeanScore,
    lengthBucket,
    hash,
  };
}
