import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { sampleQuerySchema } from "@slopism/shared";
import { sampleChain } from "@/services/chain.service";
import { getOrCreateSessionId } from "@/lib/session";

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const parsed = sampleQuerySchema.safeParse(params);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query", code: "VALIDATION_ERROR", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const sessionId = await getOrCreateSessionId();
  const candidate = await sampleChain(parsed.data.mode, sessionId);
  return NextResponse.json(candidate);
}
