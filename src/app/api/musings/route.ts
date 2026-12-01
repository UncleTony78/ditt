import { NextResponse } from "next/server";
import { z } from "zod";
import { getOwner } from "@/lib/auth";
import { MUSINGS_MODEL, type MapNode } from "@/lib/musings";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  action: z.enum(["map", "expand", "sharpen", "questions", "connect", "actions", "chat"]),
  noteId: z.string().uuid().optional(),
  title: z.string().max(300),
  body: z.string().max(60_000),
  category: z.string().max(80).optional(),
  question: z.string().max(4000).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .max(20)
    .optional(),
});

// Per-instance throttle so a stuck tab can't run up the bill.
const recent: number[] = [];
function throttled() {
  const now = Date.now();
  while (recent.length && now - recent[0] > 60_000) recent.shift();
  if (recent.length >= 20) return true;
  recent.push(now);
  return false;
}

const VOICE = `You are the thinking partner inside a private notebook belonging to anthony., a Nigerian writer and builder.
He uses it for ideas, brainstorms, and feedback from sessions. Be direct, warm and concrete.
Write in plain British English. Use short paragraphs and Markdown lists or headings only when they help.
Never invent facts about his life. When the note is thin, say what is missing instead of padding.`;

const TASKS: Record<string, string> = {
  expand:
    "Develop the ideas in this note further. Keep his angle; add depth, examples and the next layer of thinking. Return Markdown he can paste under the note.",
  sharpen:
    "Rewrite this note so it is clearer and tighter, keeping his voice and every idea. Return only the rewritten note in Markdown.",
  questions:
    "List the 5 to 8 most useful questions this note raises, the ones that would move the thinking forward. One line each, as a Markdown list.",
  actions:
    "Treat this note as feedback from a session or meeting. Pull out concrete next steps as a Markdown checklist (- [ ] ...), each starting with a verb, then a one-line summary of what was decided.",
  connect:
    "Below the note is a list of his other notes. Point out the real connections: which notes relate, how, and one idea that combines them. Refer to notes by their titles. If nothing truly connects, say so.",
};

// Three levels below the centre: enough for a readable map, strict enough for structured output.
const leaf = { type: "object", properties: { label: { type: "string" } }, required: ["label"], additionalProperties: false };
const level = (child: object) => ({
  type: "object",
  properties: { label: { type: "string" }, children: { type: "array", items: child } },
  required: ["label", "children"],
  additionalProperties: false,
});
const MAP_SCHEMA = level(level(level(leaf)));

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const owner = await getOwner();
  if (!owner) return NextResponse.json({ error: "Sign in to the studio first." }, { status: 401 });

  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ error: "Add OPENAI_API_KEY to .env.local and restart the server." }, { status: 503 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (throttled()) return NextResponse.json({ error: "Too many requests in a minute. Wait a moment." }, { status: 429 });

  const { action, title, body, category, question, history, noteId } = parsed.data;
  const note = `# ${title || "Untitled"}${category ? `\n(Category: ${category})` : ""}\n\n${body || "(empty note)"}`;

  let input: { role: "user" | "assistant"; content: string }[];
  let instructions = VOICE;
  let format: object | undefined;

  if (action === "map") {
    instructions += `\nTurn the note into a mind map. The centre is the note's core idea in a few words.
Branches are the main themes (3 to 7), each with specific sub-points (2 to 5) and, where useful, one more level.
Labels are short: 2 to 8 words, no full sentences, no numbering. Include gaps worth exploring as branches if the note is thin.`;
    input = [{ role: "user", content: note }];
    format = { type: "json_schema", name: "mind_map", schema: MAP_SCHEMA, strict: true };
  } else if (action === "chat") {
    instructions += `\nThe note he is looking at right now:\n\n${note}`;
    input = [...(history ?? []), { role: "user", content: question?.trim() || "What do you think of this note?" }];
  } else {
    let content = `${TASKS[action]}\n\n${note}`;
    if (action === "connect") {
      const { data: others } = await owner.supabase
        .from("notes")
        .select("id, title, body")
        .order("updated_at", { ascending: false })
        .limit(60);
      const list = (others ?? [])
        .filter((n) => n.id !== noteId && (n.title || n.body))
        .map((n) => `- ${n.title || "Untitled"}: ${String(n.body).replace(/\s+/g, " ").slice(0, 280)}`)
        .join("\n");
      content += `\n\n## His other notes\n${list || "(no other notes yet)"}`;
    }
    input = [{ role: "user", content }];
  }

  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MUSINGS_MODEL,
        instructions,
        input,
        reasoning: { effort: "low" },
        max_output_tokens: 4000,
        store: false,
        ...(format ? { text: { format } } : {}),
      }),
      signal: AbortSignal.timeout(110_000),
    });
    const json = (await res.json().catch(() => null)) as {
      output?: { type: string; content?: { type: string; text?: string }[] }[];
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      const hint =
        res.status === 401
          ? "OpenAI rejected the API key."
          : res.status === 429
            ? "OpenAI says the account is out of credit or rate limited."
            : "The assistant didn't answer.";
      return NextResponse.json({ error: hint }, { status: 502 });
    }
    const text = (json?.output ?? [])
      .filter((o) => o.type === "message")
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text ?? "")
      .join("")
      .trim();
    if (!text) return NextResponse.json({ error: "The assistant returned nothing. Try again." }, { status: 502 });

    if (action === "map") {
      try {
        return NextResponse.json({ map: JSON.parse(text) as MapNode });
      } catch {
        return NextResponse.json({ error: "The map came back malformed. Try again." }, { status: 502 });
      }
    }
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: "The assistant took too long. Try again." }, { status: 504 });
  }
}
