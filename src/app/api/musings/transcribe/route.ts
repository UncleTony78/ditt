import { NextResponse } from "next/server";
import { guardOwner, openAiError } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 120;

const recent: number[] = [];
// Vercel caps request bodies at 4.5 MB, about 15 minutes of compressed speech.
const MAX_BYTES = 4_400_000;

/** Speech to text for dictation and voice chat. Audio goes to OpenAI and is not stored. */
export async function POST(request: Request) {
  const g = await guardOwner(request, recent, 30);
  if ("error" in g) return g.error;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "No audio received." }, { status: 400 });
  }
  const file = form.get("audio");
  if (!(file instanceof Blob) || file.size === 0) return NextResponse.json({ error: "No audio received." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That recording is too long. Keep it under about 15 minutes." }, { status: 413 });
  if (!/^audio\/|^video\/webm/.test(file.type)) return NextResponse.json({ error: "That isn't audio." }, { status: 415 });

  const ext = file.type.includes("mp4") ? "mp4" : file.type.includes("ogg") ? "ogg" : file.type.includes("mpeg") ? "mp3" : "webm";
  const out = new FormData();
  out.append("model", "gpt-4o-transcribe");
  out.append("file", file, `speech.${ext}`);
  out.append("prompt", "A Nigerian writer dictating notes and ideas. Keep Nigerian names, places and Pidgin as spoken. Add punctuation.");

  try {
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${g.key}` },
      body: out,
      signal: AbortSignal.timeout(110_000),
    });
    const json = (await res.json().catch(() => null)) as { text?: string } | null;
    if (!res.ok) return NextResponse.json({ error: openAiError(res.status) }, { status: 502 });
    const text = json?.text?.trim() ?? "";
    if (!text) return NextResponse.json({ error: "Didn't catch anything. Try again, a little closer to the mic." }, { status: 422 });
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: "Transcription took too long. Try a shorter recording." }, { status: 504 });
  }
}
