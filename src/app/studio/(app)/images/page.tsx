import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import type { ImageRow } from "@/lib/types";
import { ImageDesk } from "./ImageDesk";

export const metadata: Metadata = { title: "Images" };

export default async function StudioImagesPage() {
  const { supabase } = await requireOwner();
  const { data } = await supabase.from("images").select("*").order("created_at", { ascending: false }).limit(1000);
  return (
    <main className="s-page">
      <div className="s-head">
        <h1 className="s-title">Images</h1>
      </div>
      <ImageDesk images={(data ?? []) as ImageRow[]} ready={{ openai: Boolean(process.env.OPENAI_API_KEY), hf: Boolean(process.env.HF_TOKEN) }} />
    </main>
  );
}
