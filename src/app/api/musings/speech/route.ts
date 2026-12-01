import { NextResponse } from "next/server";
import { z } from "zod";
import { guardOwner, openAiError } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 60;

const recent: number[] = [];
const Body = z.object({ text: z.string().min(1).max(4000) });

/** Reads an assistant reply aloud. Markdown is flattened so the voice doesn't read symbols. */
export async function POST(request: Request) {
  const g = await guardOwner(request, recent, 30);
  if ("error" in g) return g.error;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });

  const spoken = parsed.data.text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(#{1,6}|>|[-*+]\s\[[ x]\]|[-*+]|\d+\.)\s+/gm, "")
    .replace(/\|/g, ", ")
    .replace(/[*_~`#]/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .slice(0, 4000);

  try {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${g.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        voice: "onyx",
        input: spoken,
        response_format: "mp3",
        instructions: "A calm, warm thinking partner. Natural pace, clear, unhurried.",
      }),
      signal: AbortSignal.timeout(55_000),
    });
    if (!res.ok || !res.body) return NextResponse.json({ error: openAiError(res.status) }, { status: 502 });
    return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The voice took too long." }, { status: 504 });
  }
}
