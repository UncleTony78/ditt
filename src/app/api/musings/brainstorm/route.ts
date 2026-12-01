import { NextResponse } from "next/server";
import { z } from "zod";
import { guardOwner, openAiError } from "@/lib/guard";
import { MUSINGS_MODEL, type BrainstormAction } from "@/lib/musings";

export const runtime = "nodejs";
export const maxDuration = 120;

const recent: number[] = [];

const Body = z.object({
  title: z.string().max(300),
  body: z.string().max(60_000),
  path: z.string().max(400).optional(),
  subpages: z.array(z.string().max(300)).max(50).optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(12_000) })).max(40),
  message: z.string().min(1).max(8000),
});

const INSTRUCTIONS = `You are the brainstorming partner inside a private notebook belonging to anthony., a Nigerian writer and builder.
Together you turn loose ideas into very structured notes. You can change the page he has open.

How you talk
- Write in plain British English. Be direct, warm and concrete. No filler, no praise for its own sake.
- Every reply is structured Markdown: a short line or two reflecting back what you heard (bullets if there are several points),
  any options or a quick structure you suggest, then at most three sharp, numbered questions that move the thinking forward.
- Ask about what is missing: the goal, the audience, constraints, examples, decisions, next steps. One idea at a time.
- Never invent facts about his life. If you assume something, label it "(assumption)" or ask.

When you change the page
- Only act when he asks you to write, update, organise or create something, or says yes to an offer you made.
  Otherwise "actions" is an empty list. After three or four exchanges, offer to write the page.
- Page style: don't repeat the page title as a heading. Start with a one-line summary in bold, then ## sections, short bullets, tables for comparisons,
  "- [ ]" for actions, > for a key quote. Keep his words and voice. Use only Markdown: headings, lists, to-dos, tables,
  quotes, bold, italic, links. No HTML, no toggles, no code fences unless it is code.
- replace_page: the complete new page. It must keep everything already on the page unless he asked to remove it;
  restructure, don't drop. append_to_page: only the new section(s). set_title: a short title (2 to 6 words), when the page is
  untitled or the focus changed. create_subpage: a distinct topic that deserves its own page, with its full content.
- For actions you don't use a field for, set it to an empty string.
- When you act, the reply says in one or two lines what you changed, then carries on the conversation.`;

const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["set_title", "replace_page", "append_to_page", "create_subpage"] },
          title: { type: "string" },
          markdown: { type: "string" },
        },
        required: ["type", "title", "markdown"],
        additionalProperties: false,
      },
    },
  },
  required: ["reply", "actions"],
  additionalProperties: false,
};

export async function POST(request: Request) {
  const g = await guardOwner(request, recent, 20);
  if ("error" in g) return g.error;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const { title, body, path, subpages, history, message } = parsed.data;

  const page = [
    `# ${title || "Untitled"}`,
    path ? `Location: ${path}` : "",
    subpages?.length ? `Pages inside it: ${subpages.join(", ")}` : "",
    "",
    body.trim() || "(the page is empty)",
  ]
    .filter((l, i) => l || i > 2)
    .join("\n");

  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${g.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MUSINGS_MODEL,
        instructions: `${INSTRUCTIONS}\n\nThe page as it stands right now:\n\n${page}`,
        input: [...history, { role: "user", content: message }],
        reasoning: { effort: "low" },
        max_output_tokens: 8000,
        store: false,
        text: { format: { type: "json_schema", name: "brainstorm_turn", schema: SCHEMA, strict: true } },
      }),
      signal: AbortSignal.timeout(115_000),
    });
    const json = (await res.json().catch(() => null)) as {
      output?: { type: string; content?: { type: string; text?: string }[] }[];
    } | null;
    if (!res.ok) return NextResponse.json({ error: openAiError(res.status) }, { status: 502 });
    const text = (json?.output ?? [])
      .filter((o) => o.type === "message")
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text ?? "")
      .join("");
    const turn = JSON.parse(text) as { reply: string; actions: BrainstormAction[] };
    return NextResponse.json(turn);
  } catch {
    return NextResponse.json({ error: "The assistant took too long or answered oddly. Try again." }, { status: 504 });
  }
}
