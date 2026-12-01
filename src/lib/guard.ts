import "server-only";
import { NextResponse } from "next/server";
import { getOwner } from "@/lib/auth";

/**
 * Shared checks for the studio's AI routes: same-origin, signed-in owner,
 * an OpenAI key, and a per-instance burst limit.
 */
export async function guardOwner(request: Request, bucket: number[], perMinute: number) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return { error: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  const owner = await getOwner();
  if (!owner) return { error: NextResponse.json({ error: "Sign in to the studio first." }, { status: 401 }) };
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    return { error: NextResponse.json({ error: "Add OPENAI_API_KEY to .env.local and restart the server." }, { status: 503 }) };
  }
  const now = Date.now();
  while (bucket.length && now - bucket[0] > 60_000) bucket.shift();
  if (bucket.length >= perMinute) {
    return { error: NextResponse.json({ error: "Too many requests in a minute. Wait a moment." }, { status: 429 }) };
  }
  bucket.push(now);
  return { owner, key };
}

export function openAiError(status: number) {
  return status === 401
    ? "OpenAI rejected the API key."
    : status === 429
      ? "OpenAI says the account is out of credit or rate limited."
      : "OpenAI didn't answer.";
}
