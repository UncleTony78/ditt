import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArticleHead, Prose } from "@/components/Prose";
import { isConfigured } from "@/lib/env";
import { shortDate } from "@/lib/format";
import { portableMarkdown } from "@/lib/musings-export";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ token: string }> };

/** One shared Musings page, read-only. Returns null if the link was switched off or never existed. */
const getShared = cache(async (token: string) => {
  if (!isConfigured || !/^[A-Za-z0-9_-]{24,64}$/.test(token)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("shared_note", { token });
  const row = Array.isArray(data) ? data[0] : null;
  return row as { title: string; body: string; updated_at: string } | null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const page = await getShared(token);
  return {
    title: page ? page.title || "Untitled" : "Not found",
    // Shared by link only: keep it out of search results.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function SharedPage({ params }: Props) {
  const { token } = await params;
  const page = await getShared(token);
  if (!page) notFound();

  return (
    <article className="article">
      <div className="post post--aside-none post--size-m post--align-left post--space-normal">
        <div className="post__strip type">
          <span className="mute">Shared from Musings</span>
        </div>
        <ArticleHead title={page.title || "Untitled"} meta={<>Updated {shortDate(page.updated_at)}</>} />
        <Prose source={portableMarkdown(page.body)} />
      </div>
    </article>
  );
}
