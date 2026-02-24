import { NextResponse } from "next/server";
import { z } from "zod";
import { voteOnChain } from "@/services/chain.service";
import { verifyTurnstile } from "@/lib/turnstile";
import { checkRateLimit } from "@/lib/rate-limit";
import { getOrCreateSessionId } from "@/lib/session";
import { settings } from "@/settings";

const voteBodySchema = z
  .object({
    value: z.literal(1).or(z.literal(-1)),
    nodeIds: z.array(z.string()).min(2),
    turnstileToken: z.string().min(1).optional(),
  })
  .strict();

function isAlreadyVotedError(
  error: unknown,
): error is { name: string; code?: string; chainId?: string } {
  if (!error || typeof error !== "object") return false;
  const maybe = error as { name?: unknown; code?: unknown };
  return maybe.name === "ChainAlreadyVotedError" || maybe.code === "ALREADY_VOTED";
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: chainId } = await params;

  // IP rate limiting
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  const rateCheck = await checkRateLimit(ip);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Too many votes", code: "RATE_LIMITED" },
      {
        status: 429,
        headers: {
          "Retry-After": String(
            Math.ceil((rateCheck.retryAfterMs ?? 0) / 1000),
          ),
        },
      },
    );
  }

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
      {
        error: "Invalid body",
        code: "VALIDATION_ERROR",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  // Turnstile verification (required when secret is configured)
  const turnstileRequired = !!settings.TURNSTILE_SECRET_KEY;
  if (turnstileRequired && !parsed.data.turnstileToken) {
    console.warn("[vote] turnstile token missing, ip:", ip);
    return NextResponse.json(
      { error: "Captcha token required", code: "TURNSTILE_REQUIRED" },
      { status: 403 },
    );
  }
  if (parsed.data.turnstileToken) {
    const turnstile = await verifyTurnstile(parsed.data.turnstileToken, ip);
    if (!turnstile.success) {
      console.warn("[vote] turnstile verify failed, ip:", ip, "error:", turnstile.error);
      return NextResponse.json(
        { error: "Captcha verification failed", code: "TURNSTILE_FAILED" },
        { status: 403 },
      );
    }
  }

  // Anonymous session cookie
  const sessionId = await getOrCreateSessionId();
  const resolvedChainId = chainId === "new" ? null : chainId;

  try {
    const result = await voteOnChain(
      resolvedChainId,
      parsed.data.nodeIds,
      sessionId,
      parsed.data.value,
    );
    return NextResponse.json(result);
  } catch (error) {
    if (isAlreadyVotedError(error)) {
      return NextResponse.json(
        { error: "Already voted on this chain", code: "ALREADY_VOTED" },
        { status: 409 },
      );
    }
    throw error;
  }
}
