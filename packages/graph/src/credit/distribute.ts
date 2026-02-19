import type { CreditDelta } from "../types";

export function distributeCredit(
  chainNodeIds: string[],
  voteValue: number,
  creditPerVote: number,
): CreditDelta[] {
  const deltas: CreditDelta[] = [];

  for (let i = 0; i < chainNodeIds.length - 1; i++) {
    deltas.push({
      parentId: chainNodeIds[i],
      childId: chainNodeIds[i + 1],
      creditDelta: voteValue * creditPerVote,
    });
  }

  return deltas;
}
