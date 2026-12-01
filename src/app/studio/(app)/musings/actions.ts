"use server";

import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import type { Note, NoteCategory } from "@/lib/musings";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const id = z.string().uuid();
const MIGRATE = "The notebook needs its database tables. Run supabase/migrations/0004_musings.sql in the SQL Editor.";

function fail(error: { code?: string } | null, fallback: string): { ok: false; error: string } {
  if (error?.code === "42P01" || error?.code === "PGRST205") return { ok: false, error: MIGRATE };
  return { ok: false, error: fallback };
}

// ── Categories ─────────────────────────────────────────────────
export async function createCategory(name: string): Promise<Result<NoteCategory>> {
  const { supabase } = await requireOwner();
  const parsed = z.string().trim().min(1, "Name the category.").max(80).safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { count } = await supabase.from("note_categories").select("id", { count: "exact", head: true });
  const { data, error } = await supabase
    .from("note_categories")
    .insert({ name: parsed.data, position: count ?? 0 })
    .select("*")
    .single();
  if (error) return fail(error, "Couldn't create the category.");
  return { ok: true, data: data as NoteCategory };
}

export async function renameCategory(categoryId: string, name: string): Promise<Result> {
  const { supabase } = await requireOwner();
  const parsed = z.object({ id, name: z.string().trim().min(1).max(80) }).safeParse({ id: categoryId, name });
  if (!parsed.success) return { ok: false, error: "Give the category a name." };
  const { error } = await supabase.from("note_categories").update({ name: parsed.data.name }).eq("id", parsed.data.id);
  if (error) return fail(error, "Couldn't rename the category.");
  return { ok: true, data: undefined };
}

/** Deleting a category keeps its notes; they move to Unsorted. */
export async function deleteCategory(categoryId: string): Promise<Result> {
  const { supabase } = await requireOwner();
  if (!id.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const { error } = await supabase.from("note_categories").delete().eq("id", categoryId);
  if (error) return fail(error, "Couldn't delete the category.");
  return { ok: true, data: undefined };
}

// ── Notes ──────────────────────────────────────────────────────
export async function createNote(categoryId: string | null): Promise<Result<Note>> {
  const { supabase } = await requireOwner();
  if (categoryId !== null && !id.safeParse(categoryId).success) return { ok: false, error: "Unknown category." };
  const { data, error } = await supabase.from("notes").insert({ category_id: categoryId }).select("*").single();
  if (error) return fail(error, "Couldn't create the note.");
  return { ok: true, data: data as Note };
}

const MapNode: z.ZodType<{ label: string; children?: unknown[] }> = z.lazy(() =>
  z.object({ label: z.string().max(200), children: z.array(MapNode).max(12).optional() }),
);

const NotePatch = z.object({
  id,
  title: z.string().max(300).optional(),
  body: z.string().max(200_000).optional(),
  category_id: id.nullable().optional(),
  pinned: z.boolean().optional(),
  map: MapNode.nullable().optional(),
});

export async function updateNote(patch: z.infer<typeof NotePatch>): Promise<Result<{ updated_at: string }>> {
  const { supabase } = await requireOwner();
  const parsed = NotePatch.safeParse(patch);
  if (!parsed.success) return { ok: false, error: "That change couldn't be saved." };
  const { id: noteId, ...rest } = parsed.data;
  const { data, error } = await supabase.from("notes").update(rest).eq("id", noteId).select("updated_at").single();
  if (error) return fail(error, "Couldn't save. Check your connection.");
  return { ok: true, data: { updated_at: data.updated_at as string } };
}

export async function deleteNote(noteId: string): Promise<Result> {
  const { supabase } = await requireOwner();
  if (!id.safeParse(noteId).success) return { ok: false, error: "Unknown note." };
  const { error } = await supabase.from("notes").delete().eq("id", noteId);
  if (error) return fail(error, "Couldn't delete the note.");
  return { ok: true, data: undefined };
}
