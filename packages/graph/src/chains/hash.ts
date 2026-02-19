import { createHash } from "node:crypto";

export function hashChain(nodeIds: string[]): string {
  const sorted = nodeIds.toSorted().join(",");
  return createHash("sha256").update(sorted).digest("hex");
}
