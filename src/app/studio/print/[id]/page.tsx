import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleHead, Prose } from "@/components/Prose";
import { requireOwner } from "@/lib/auth";
import { shortDate } from "@/lib/format";
import { portableMarkdown } from "@/lib/musings-export";
import { PrintBar } from "./PrintBar";
import "./print.css";

export const metadata: Metadata = { title: "Print" };

type Row = { id: string; parent_id: string | null; position: number; title: string; body: string; updated_at: string; created_at: string };

/** A clean, paper-ready version of a Musings page, for "Save as PDF". Optionally with every page inside it. */
export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ with?: string }>;
}) {
  const { id } = await params;
  const { with: withPages } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireOwner();

  const { data } = await supabase.from("notes").select("id, parent_id, position, title, body, updated_at, created_at").limit(5000);
  const rows = (data ?? []) as Row[];
  const root = rows.find((r) => r.id === id);
  if (!root) notFound();

  // The page, then (if asked) every page inside it, depth-first in sidebar order.
  const pages: { row: Row; depth: number }[] = [{ row: root, depth: 0 }];
  if (withPages === "pages") {
    const walk = (parent: string, depth: number) =>
      rows
        .filter((r) => r.parent_id === parent)
        .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
        .forEach((r) => {
          pages.push({ row: r, depth });
          walk(r.id, depth + 1);
        });
    walk(root.id, 1);
  }

  return (
    <main className="print">
      <PrintBar title={root.title || "Untitled"} />
      {pages.map(({ row, depth }, i) => (
        <section key={row.id} className={`print__page${i > 0 ? " print__page--next" : ""}`} data-depth={depth}>
          <div className="post post--aside-none post--size-m post--align-justify post--space-normal">
            <ArticleHead title={row.title || "Untitled"} meta={<>{shortDate(row.updated_at)}</>} />
            {row.body.trim() ? <Prose source={portableMarkdown(row.body)} /> : <p className="mute type">Empty page.</p>}
          </div>
        </section>
      ))}
    </main>
  );
}
