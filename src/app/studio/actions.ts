"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { slugify } from "@/lib/format";
import { storeImageBytes } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true; id?: string; message?: string; path?: string } | { ok: false; error: string };

// ── Auth ───────────────────────────────────────────────────────
const SignIn = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
});

export async function signIn(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  if (!isConfigured) {
    return { ok: false, error: "Supabase isn't connected yet. Add your keys to .env.local, then restart the server." };
  }
  const parsed = SignIn.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { ok: false, error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // One message for every failure so the form never reveals which accounts exist.
  if (error) return { ok: false, error: "That email and password don't match. Try again." };

  const { data: owner } = await supabase.rpc("is_owner");
  if (owner !== true) {
    await supabase.auth.signOut();
    return { ok: false, error: "This account can't open the studio." };
  }
  redirect("/studio");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/studio/login");
}

// ── Posts ──────────────────────────────────────────────────────
const PostInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Give the post a title.").max(300),
  slug: z
    .string()
    .trim()
    .max(120)
    .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "Slugs use lowercase letters, numbers and single hyphens."),
  kind: z.enum(["text", "image"]),
  dek: z.string().max(600),
  body: z.string().max(200_000),
  cover_image_id: z.string().uuid().nullable(),
  status: z.enum(["draft", "published"]),
  layout: z.enum(["top", "wide", "side", "none"]),
  sidebar: z.enum(["none", "left", "right"]),
  spacing: z.enum(["tight", "normal", "airy"]),
  text_size: z.enum(["s", "m", "l"]),
  text_align: z.enum(["left", "justify"]),
});

export type PostInputT = z.infer<typeof PostInput>;

export async function savePost(input: PostInputT): Promise<ActionResult> {
  const { supabase } = await requireOwner();
  const parsed = PostInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };

  const { id, ...rest } = parsed.data;
  const row = { ...rest, slug: rest.slug || slugify(rest.title) || `post-${Date.now()}` };
  if (row.kind === "image" && row.status === "published" && !row.cover_image_id) {
    return { ok: false, error: "Image posts need an image before they can be published." };
  }

  const query = id
    ? supabase.from("posts").update(row).eq("id", id).select("id, slug").single()
    : supabase.from("posts").insert(row).select("id, slug").single();
  const { data, error } = await query;

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: `The slug "${row.slug}" is already used by another post. Change it and save again.` };
    }
    if (error.code === "PGRST204" || error.code === "42703" || error.code === "23514") {
      return {
        ok: false,
        error: "The database needs an update. Run the newest files in supabase/migrations (0002, then 0003) in the SQL Editor, then save again.",
      };
    }
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true, id: data.id, message: row.status === "published" ? "Published" : "Saved" };
}

export async function deletePost(id: string): Promise<ActionResult> {
  const { supabase } = await requireOwner();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Unknown post." };
  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) return { ok: false, error: "Couldn't delete the post. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}

// ── Images ─────────────────────────────────────────────────────
export async function uploadImage(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireOwner();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to upload." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await storeImageBytes(supabase, bytes, {
    alt: String(form.get("alt") ?? ""),
    source: "upload",
    in_gallery: form.get("in_gallery") === "on",
    width: Number(form.get("width")) || undefined,
    height: Number(form.get("height")) || undefined,
  });
  if (result.ok) revalidatePath("/images");
  return result;
}

const ImagePatch = z.object({
  id: z.string().uuid(),
  alt: z.string().max(500).optional(),
  in_gallery: z.boolean().optional(),
});

export async function updateImage(input: z.infer<typeof ImagePatch>): Promise<ActionResult> {
  const { supabase } = await requireOwner();
  const parsed = ImagePatch.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the fields and try again." };
  const { id, ...patch } = parsed.data;
  const { error } = await supabase.from("images").update(patch).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update the image. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteImage(id: string): Promise<ActionResult> {
  const { supabase } = await requireOwner();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Unknown image." };
  const { data: img } = await supabase.from("images").select("path").eq("id", id).single();
  if (!img) return { ok: false, error: "Image not found." };
  const { error } = await supabase.from("images").delete().eq("id", id);
  if (error) return { ok: false, error: "Couldn't delete the image. Try again." };
  await supabase.storage.from("media").remove([img.path]);
  revalidatePath("/", "layout");
  return { ok: true };
}
