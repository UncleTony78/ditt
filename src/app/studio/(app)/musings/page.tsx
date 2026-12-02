import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import type { Note } from "@/lib/musings";
import type { ImageRow } from "@/lib/types";
import { Musings } from "./Musings";
import "./musings.css";
import "./editor.css";
import "./voice.css";

export const metadata: Metadata = { title: "Musings" };

const MISSING = new Set(["PGRST205", "42P01", "42703", "PGRST204"]);

export default async function MusingsPage({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const { note } = await searchParams;
  const { supabase } = await requireOwner();
  const [notes, images] = await Promise.all([
    // Naming the page columns makes a missing migration show up here as an error.
    supabase.from("notes").select("id, parent_id, position, title, body, map, pinned, share_token, created_at, updated_at").limit(5000),
    supabase.from("images").select("*").order("created_at", { ascending: false }).limit(500),
  ]);

  if (notes.error && MISSING.has(notes.error.code ?? "")) {
    return (
      <main className="s-page">
        <h1 className="s-title">Update Musings</h1>
        <p className="s-lede">
          The notebook needs a database update. In Supabase → SQL Editor, run{" "}
          any of these you haven&apos;t run yet, in order: <code>0004_musings.sql</code>,{" "}
          <code>0005_musings_pages.sql</code>, <code>0006_musings_share.sql</code> (all in{" "}
          <code>supabase/migrations</code>). Reload this page after.
        </p>
      </main>
    );
  }

  return (
    <Musings
      initialNotes={(notes.data ?? []) as Note[]}
      initialNoteId={note && /^[0-9a-f-]{36}$/i.test(note) ? note : null}
      images={(images.data ?? []) as ImageRow[]}
      aiReady={Boolean(process.env.OPENAI_API_KEY)}
    />
  );
}
