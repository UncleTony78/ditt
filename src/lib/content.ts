import "server-only";
import { cache } from "react";
import { isConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { SAMPLE_IMAGES, SAMPLE_POSTS } from "@/lib/sample";
import type { ImageRow, PostWithCover } from "@/lib/types";

// `*` rather than a column list, so a post still loads if a newer display column
// hasn't been migrated yet (missing settings fall back to DISPLAY_DEFAULTS).
const POST_COLUMNS = "*, cover:images!posts_cover_image_id_fkey(*)";

/** Published posts, newest first. Falls back to marked sample content when Supabase isn't connected. */
export const getPublishedPosts = cache(async (): Promise<PostWithCover[]> => {
  if (!isConfigured) return SAMPLE_POSTS;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .select(POST_COLUMNS)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Couldn't load posts.");
  return (data ?? []) as unknown as PostWithCover[];
});

export async function getPublishedPost(slug: string): Promise<PostWithCover | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  if (!isConfigured) return SAMPLE_POSTS.find((p) => p.slug === slug) ?? null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("posts")
    .select(POST_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  return (data as unknown as PostWithCover) ?? null;
}

export async function getGalleryImages(): Promise<ImageRow[]> {
  if (!isConfigured) return SAMPLE_IMAGES;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("images")
    .select("*")
    .eq("in_gallery", true)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Couldn't load images.");
  return (data ?? []) as ImageRow[];
}

/** Published posts as sidebar links, for the studio preview. */
export function publishedLinks(supabase: Awaited<ReturnType<typeof createClient>>) {
  return supabase
    .from("posts")
    .select("id, slug, title, kind, published_at")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(20);
}
