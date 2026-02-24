import { cookies } from "next/headers";
import { randomUUID } from "crypto";

const SESSION_COOKIE = "slop_sid";
const MAX_AGE = 365 * 24 * 60 * 60; // 1 year

export async function getOrCreateSessionId(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(SESSION_COOKIE);

  if (existing?.value) return existing.value;

  const sessionId = randomUUID();
  cookieStore.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });

  return sessionId;
}
