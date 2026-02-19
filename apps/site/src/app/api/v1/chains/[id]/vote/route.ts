import { NextResponse } from "next/server";
import { z } from "zod";
import { voteOnChain } from "@/services/chain.service";

const voteBodySchema = z
  .object({
    value: z.literal(1).or(z.literal(-1)),
    nodeIds: z.array(z.string()).min(2),
  })
  .strict();

const TEMP_USER_ID = "temp-user";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: chainId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  const parsed = voteBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", code: "VALIDATION_ERROR", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const resolvedChainId = chainId === "new" ? null : chainId;

  const result = await voteOnChain(
    resolvedChainId,
    parsed.data.nodeIds,
    TEMP_USER_ID,
    parsed.data.value,
  );

  return NextResponse.json(result);
}
