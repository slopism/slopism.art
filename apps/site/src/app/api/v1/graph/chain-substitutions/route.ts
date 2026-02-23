import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getChainSubstitutionsFromNodeIds } from "@/services/chain.service";

const querySchema = z
  .object({
    nodeIds: z.string(),
    hops: z.string().optional(),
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

  const parsedHops = z.coerce.number().int().min(1).max(3).safeParse(
    parsedQuery.data.hops ?? "1",
  );
  if (!parsedHops.success) {
    return NextResponse.json(
      {
        error: "Invalid hops",
        code: "VALIDATION_ERROR",
        details: parsedHops.error.flatten(),
      },
      { status: 400 },
    );
  }

  const substitutions = await getChainSubstitutionsFromNodeIds(
    parsedIds.data,
    parsedHops.data,
  );
  if (!substitutions) {
    return NextResponse.json({ chainNodes: [], substitutions: [] });
  }
  return NextResponse.json(substitutions);
}
