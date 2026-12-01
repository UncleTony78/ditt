import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import type { ImageRow } from "@/lib/types";
import { Editor } from "../../Editor";

export const metadata: Metadata = { title: "New post" };

export default async function NewPostPage() {
  const { supabase } = await requireOwner();
  const { data } = await supabase.from("images").select("*").order("created_at", { ascending: false }).limit(500);
  return <Editor images={(data ?? []) as ImageRow[]} />;
}
