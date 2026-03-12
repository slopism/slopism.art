import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { FeedMode } from "@slopism/graph";
import { sampleQuerySchema } from "@slopism/shared";
import { sampleChain } from "@/services/chain.service";
import { getFeedCursor, getOrCreateSessionId, setFeedCursor } from "@/lib/session";

const FEED_ROTATION: FeedMode[] = ["new", "random", "new", "hot"];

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
  const modeOverride = parsed.data.mode;
  const feedCursor = modeOverride ? 0 : await getFeedCursor();
  const mode = modeOverride ?? FEED_ROTATION[feedCursor % FEED_ROTATION.length];
  const candidate = await sampleChain(mode, sessionId);

  if (!modeOverride) {
    await setFeedCursor((feedCursor + 1) % FEED_ROTATION.length);
  }

  return NextResponse.json(candidate);
}
