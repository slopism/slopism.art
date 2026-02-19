import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEdgesBetween } from "@/services/edge.service";

const bodySchema = z.object({
  nodeIds: z.array(z.string()).min(2).max(100_000),
});

/**
 * POST /api/v1/graph/edges
 * Body: { nodeIds: ["id1", "id2", ...] }
 *
 * Returns edges where both endpoints are in the given set.
 * Used by the graph renderer for additive LOD edge display.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const result = bodySchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: result.error.flatten() },
      { status: 422 },
    );
  }

  const edges = await getEdgesBetween(result.data.nodeIds);
  return NextResponse.json(edges);
}
