"use server";

import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import type { Note } from "@/lib/musings";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const id = z.string().uuid();
const MIGRATE =
  "The notebook needs a database update. Run the newest files in supabase/migrations (0004, 0005, then 0006) in the SQL Editor.";

function fail(error: { code?: string } | null, fallback: string): { ok: false; error: string } {
  if (error?.code === "42P01" || error?.code === "PGRST205" || error?.code === "PGRST204" || error?.code === "42703") {
    return { ok: false, error: MIGRATE };
  }
  return { ok: false, error: fallback };
}

export async function createPage(input: {
  parent_id: string | null;
  position: number;
  title?: string;
  body?: string;
}): Promise<Result<Note>> {
  const { supabase } = await requireOwner();
  const parsed = z
    .object({
      parent_id: id.nullable(),
      position: z.number().finite(),
      title: z.string().max(300).optional(),
      body: z.string().max(200_000).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't create the page." };
  const { data, error } = await supabase.from("notes").insert(parsed.data).select("*").single();
  if (error) return fail(error, "Couldn't create the page.");
  return { ok: true, data: data as Note };
}

const MapNode: z.ZodType<{ label: string; children?: unknown[] }> = z.lazy(() =>
  z.object({ label: z.string().max(200), children: z.array(MapNode).max(12).optional() }),
);

const NotePatch = z.object({
  id,
  title: z.string().max(300).optional(),
  body: z.string().max(200_000).optional(),
  parent_id: id.nullable().optional(),
  position: z.number().finite().optional(),
  pinned: z.boolean().optional(),
  map: MapNode.nullable().optional(),
});

export async function updateNote(patch: z.infer<typeof NotePatch>): Promise<Result<{ updated_at: string }>> {
  const { supabase } = await requireOwner();
  const parsed = NotePatch.safeParse(patch);
  if (!parsed.success) return { ok: false, error: "That change couldn't be saved." };
  const { id: noteId, ...rest } = parsed.data;
  if (rest.parent_id === noteId) return { ok: false, error: "A page can't sit inside itself." };
  const { data, error } = await supabase.from("notes").update(rest).eq("id", noteId).select("updated_at").single();
  if (error) return fail(error, "Couldn't save. Check your connection.");
  return { ok: true, data: { updated_at: data.updated_at as string } };
}

/** Deletes the page and everything inside it (the database cascades to sub-pages). */
export async function deletePage(noteId: string): Promise<Result> {
  const { supabase } = await requireOwner();
  if (!id.safeParse(noteId).success) return { ok: false, error: "Unknown page." };
  const { error } = await supabase.from("notes").delete().eq("id", noteId);
  if (error) return fail(error, "Couldn't delete the page.");
  return { ok: true, data: undefined };
}

/** Switches on a private read-only link for one page. The token is long and random; nobody can guess it. */
export async function sharePage(noteId: string): Promise<Result<{ token: string }>> {
  const { supabase } = await requireOwner();
  if (!id.safeParse(noteId).success) return { ok: false, error: "Unknown page." };
  const { randomBytes } = await import("node:crypto");
  const token = randomBytes(24).toString("base64url");
  const { error } = await supabase
    .from("notes")
    .update({ share_token: token, shared_at: new Date().toISOString() })
    .eq("id", noteId);
  if (error) return fail(error, "Couldn't create the link.");
  return { ok: true, data: { token } };
}

/** Switches the link off. The old address stops working at once. */
export async function unsharePage(noteId: string): Promise<Result> {
  const { supabase } = await requireOwner();
  if (!id.safeParse(noteId).success) return { ok: false, error: "Unknown page." };
  const { error } = await supabase.from("notes").update({ share_token: null, shared_at: null }).eq("id", noteId);
  if (error) return fail(error, "Couldn't switch the link off.");
  return { ok: true, data: undefined };
}
