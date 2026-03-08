import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getChainOverlayFromNodeIds } from "@/services/chain.service";

const querySchema = z
  .object({
    nodeIds: z.string(),
  })
  .strict();

export async function GET(request: NextRequest) {
  const queryParams = Object.fromEntries(request.nextUrl.searchParams);
  const parsedQuery = querySchema.safeParse(queryParams);

  if (!parsedQuery.success) {
    return NextResponse.json(
      {
        error: "Invalid query",
        code: "VALIDATION_ERROR",
        details: parsedQuery.error.flatten(),
      },
      { status: 400 },
    );
  }

  const rawIds = parsedQuery.data.nodeIds
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);

  const parsedIds = z.array(z.string()).min(2).safeParse(rawIds);
  if (!parsedIds.success) {
    return NextResponse.json(
      {
        error: "Invalid nodeIds",
        code: "VALIDATION_ERROR",
        details: parsedIds.error.flatten(),
      },
      { status: 400 },
    );
  }

  const overlay = await getChainOverlayFromNodeIds(parsedIds.data);

  if (!overlay) {
    return NextResponse.json({ positions: [], nodeIds: [] });
  }
  return NextResponse.json(overlay);
}
