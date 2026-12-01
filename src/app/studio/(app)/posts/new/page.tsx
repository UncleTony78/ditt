import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { publishedLinks } from "@/lib/content";
import type { ImageRow, PostLink } from "@/lib/types";
import { Editor } from "../../Editor";

export const metadata: Metadata = { title: "New post" };

export default async function NewPostPage() {
  const { supabase } = await requireOwner();
  const [{ data }, { data: posts }] = await Promise.all([
    supabase.from("images").select("*").order("created_at", { ascending: false }).limit(500),
    publishedLinks(supabase),
  ]);
  return <Editor images={(data ?? []) as ImageRow[]} posts={(posts ?? []) as PostLink[]} />;
}
