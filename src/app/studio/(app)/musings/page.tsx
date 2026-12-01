import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import type { Note, NoteCategory } from "@/lib/musings";
import { Musings } from "./Musings";
import "./musings.css";

export const metadata: Metadata = { title: "Musings" };

export default async function MusingsPage({ searchParams }: { searchParams: Promise<{ note?: string }> }) {
  const { note } = await searchParams;
  const { supabase } = await requireOwner();
  const [cats, notes] = await Promise.all([
    supabase.from("note_categories").select("*").order("position").order("created_at"),
    supabase.from("notes").select("*").order("updated_at", { ascending: false }).limit(2000),
  ]);

  const missing = [cats.error, notes.error].some((e) => e && (e.code === "PGRST205" || e.code === "42P01"));
  if (missing) {
    return (
      <main className="s-page">
        <h1 className="s-title">Set up Musings</h1>
        <p className="s-lede">
          The notebook needs two new tables. In Supabase → SQL Editor, run <code>supabase/migrations/0004_musings.sql</code>,
          then reload this page.
        </p>
      </main>
    );
  }

  return (
    <Musings
      initialCategories={(cats.data ?? []) as NoteCategory[]}
      initialNotes={(notes.data ?? []) as Note[]}
      initialNoteId={note && /^[0-9a-f-]{36}$/i.test(note) ? note : null}
      aiReady={Boolean(process.env.OPENAI_API_KEY)}
    />
  );
}
