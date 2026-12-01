import { InferenceClient } from "@huggingface/inference";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwner } from "@/lib/auth";
import { storeImageBytes } from "@/lib/media";
import { IMAGE_MODELS, IMAGE_PROVIDERS, IMAGE_SIZES, MONO_STYLE } from "@/lib/models";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  prompt: z.string().trim().min(3, "Describe the image in a few words.").max(1000, "Keep the prompt under 1,000 characters."),
  model: z.enum(IMAGE_MODELS.map((m) => m.id) as [string, ...string[]]),
  size: z.enum(IMAGE_SIZES.map((s) => s.id) as [string, ...string[]]),
  mono: z.boolean(),
  in_gallery: z.boolean(),
});

// Per-instance throttle: a safety net so a stuck tab can't drain image credits.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 8;
const recent: number[] = [];

function throttled() {
  const now = Date.now();
  while (recent.length && now - recent[0] > WINDOW_MS) recent.shift();
  if (recent.length >= MAX_PER_WINDOW) return true;
  recent.push(now);
  return false;
}

export async function POST(request: Request) {
  // Same-origin only.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const owner = await getOwner();
  if (!owner) return NextResponse.json({ error: "Sign in to the studio first." }, { status: 401 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the prompt and try again." }, { status: 400 });
  }

  const { prompt, model, size, mono, in_gallery } = parsed.data;
  const info = IMAGE_MODELS.find((m) => m.id === model)!;
  const provider = IMAGE_PROVIDERS[info.provider];
  const key = process.env[provider.env];
  if (!key) {
    return NextResponse.json(
      { error: `${provider.label} isn't set up. Add ${provider.env} to .env.local and restart the server.` },
      { status: 503 },
    );
  }
  if (throttled()) {
    return NextResponse.json({ error: "That's a lot of images in a minute. Wait a moment, then try again." }, { status: 429 });
  }

  const dims = IMAGE_SIZES.find((s) => s.id === size)!;
  const fullPrompt = mono ? `${prompt}. ${MONO_STYLE}` : prompt;

  const result =
    info.provider === "openai" ? await viaOpenAI(key, model, fullPrompt, dims.openai) : await viaHF(key, model, fullPrompt, dims);
  if ("error" in result) {
    return NextResponse.json({ error: `${result.error} Try again or switch models.` }, { status: 502 });
  }

  const [width, height] = info.provider === "openai" ? dims.openai.split("x").map(Number) : [dims.width, dims.height];
  const stored = await storeImageBytes(owner.supabase, result.bytes, {
    alt: prompt.slice(0, 300),
    source: "generated",
    prompt: fullPrompt,
    model,
    in_gallery,
    width,
    height,
  });
  if (!stored.ok) return NextResponse.json({ error: stored.error }, { status: 500 });

  return NextResponse.json({ id: stored.id, path: stored.path });
}

type Result = { bytes: Uint8Array } | { error: string };

async function viaOpenAI(key: string, model: string, prompt: string, size: string): Promise<Result> {
  try {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, size, n: 1, quality: "high", output_format: "webp" }),
      signal: AbortSignal.timeout(110_000),
    });
    const json = (await res.json().catch(() => null)) as {
      data?: { b64_json?: string }[];
      error?: { code?: string; message?: string };
    } | null;
    if (!res.ok) {
      const detail = `${json?.error?.code ?? ""} ${json?.error?.message ?? ""}`;
      const hint =
        res.status === 401
          ? "OpenAI rejected the API key."
          : res.status === 429 || /quota|billing/i.test(detail)
            ? "OpenAI says the account is out of credit or rate limited."
            : /moderation|safety/i.test(detail)
              ? "OpenAI declined this prompt."
              : res.status === 403
                ? "This OpenAI organisation can't use this model yet (it may need verifying)."
                : "OpenAI didn't return an image.";
      return { error: hint };
    }
    const b64 = json?.data?.[0]?.b64_json;
    if (!b64) return { error: "OpenAI didn't return an image." };
    return { bytes: new Uint8Array(Buffer.from(b64, "base64")) };
  } catch {
    return { error: "OpenAI took too long to answer." };
  }
}

async function viaHF(token: string, model: string, prompt: string, dims: { width: number; height: number }): Promise<Result> {
  try {
    const client = new InferenceClient(token);
    const blob = await client.textToImage(
      { provider: "auto", model, inputs: prompt, parameters: { width: dims.width, height: dims.height } },
      { outputType: "blob" },
    );
    return { bytes: new Uint8Array(await blob.arrayBuffer()) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return {
      error: /credit|quota|402|payment/i.test(msg)
        ? "Your Hugging Face inference credits may be used up."
        : /not supported|no provider|404/i.test(msg)
          ? "No inference provider is serving this model right now."
          : "Hugging Face didn't return an image.",
    };
  }
}
