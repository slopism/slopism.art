import { settings } from "@/settings";

type TurnstileResult = { success: boolean; error?: string };

export async function verifyTurnstile(
  token: string,
  ip?: string,
): Promise<TurnstileResult> {
  const secret = settings.TURNSTILE_SECRET_KEY;
  if (!secret) return { success: true };

  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token, remoteip: ip }),
    },
  );

  const data = await res.json();
  return {
    success: data.success === true,
    error: data["error-codes"]?.[0],
  };
}
