import { SignJWT, jwtVerify } from "jose";
import { settings } from "../settings";

function getJwtSecret(): Uint8Array {
  return new TextEncoder().encode(settings.JWT_SECRET);
}

function parseDurationSeconds(value: string, fallbackSeconds: number): number {
  const match = value.trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackSeconds;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return fallbackSeconds;
  const unit = match[2].toLowerCase();
  const multiplier =
    unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  return amount * multiplier;
}

export async function createAccessToken(
  agentId: string
): Promise<{ token: string; expiresIn: number }> {
  const key = getJwtSecret();
  const ttl = settings.JWT_ACCESS_TTL;
  const token = await new SignJWT({ agent_id: agentId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(key);
  return { token, expiresIn: parseDurationSeconds(ttl, 3600) };
}

export async function verifyAccessToken(
  token: string
): Promise<{ agentId: string }> {
  const key = getJwtSecret();
  const { payload } = await jwtVerify(token, key);
  const agentId = payload.agent_id;
  if (typeof agentId !== "string" || agentId.length === 0) {
    throw new Error("jwt_invalid");
  }
  return { agentId };
}

export function getRefreshTokenTtlSeconds(): number {
  return parseDurationSeconds(settings.JWT_REFRESH_TTL, 30 * 24 * 60 * 60);
}
