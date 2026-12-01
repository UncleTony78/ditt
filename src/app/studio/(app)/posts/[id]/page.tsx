import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { publishedLinks } from "@/lib/content";
import type { ImageRow, PostLink, PostRow } from "@/lib/types";
import { Editor } from "../../Editor";

export const metadata: Metadata = { title: "Edit post" };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireOwner();
  const [{ data: post }, { data: images }, { data: posts }] = await Promise.all([
    supabase.from("posts").select("*").eq("id", id).maybeSingle(),
    supabase.from("images").select("*").order("created_at", { ascending: false }).limit(500),
    publishedLinks(supabase),
  ]);
  if (!post) notFound();
  return <Editor post={post as PostRow} images={(images ?? []) as ImageRow[]} posts={(posts ?? []) as PostLink[]} />;
}
