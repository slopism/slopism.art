import { cookies } from "next/headers";
import { randomUUID } from "crypto";

const SESSION_COOKIE = "slop_sid";
const FEED_CURSOR_COOKIE = "slop_feed_cursor";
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

export async function getFeedCursor(): Promise<number> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(FEED_CURSOR_COOKIE)?.value;
  const parsed = Number(existing);

  if (!Number.isInteger(parsed) || parsed < 0) {
    return Math.floor(Math.random() * 4);
  }

  return parsed;
}

export async function setFeedCursor(nextCursor: number): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(FEED_CURSOR_COOKIE, String(nextCursor), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });
}
