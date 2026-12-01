import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { shortDate } from "@/lib/format";
import type { PostRow } from "@/lib/types";

type Row = Pick<PostRow, "id" | "slug" | "kind" | "title" | "status" | "published_at" | "updated_at">;

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireOwner();
  const { status } = await searchParams;
  const filter = status === "draft" || status === "published" ? status : "all";

  const { data, error } = await supabase
    .from("posts")
    .select("id, slug, kind, title, status, published_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(1000);
  const posts = (data ?? []) as Row[];
  const shown = filter === "all" ? posts : posts.filter((p) => p.status === filter);
  const counts = {
    all: posts.length,
    draft: posts.filter((p) => p.status === "draft").length,
    published: posts.filter((p) => p.status === "published").length,
  };

  return (
    <main className="s-page">
      <div className="s-head">
        <h1 className="s-title">Posts</h1>
        <Link href="/studio/posts/new" className="btn btn--solid">
          New post
        </Link>
      </div>

      <div className="s-tabs type" role="group" aria-label="Filter posts">
        {(["all", "published", "draft"] as const).map((k) => (
          <Link
            key={k}
            href={k === "all" ? "/studio" : `/studio?status=${k}`}
            className="s-tab caps"
            aria-current={filter === k ? "true" : undefined}
          >
            {k === "all" ? "All" : k === "published" ? "Published" : "Drafts"} <span className="s-tab__n">{counts[k]}</span>
          </Link>
        ))}
      </div>

      {error ? (
        <p className="s-alert type" role="alert">
          Couldn&rsquo;t load posts. Refresh the page to try again.
        </p>
      ) : shown.length === 0 ? (
        <div className="s-empty">
          <p className="s-empty__title">{posts.length === 0 ? "No posts yet." : "Nothing in this view."}</p>
          <p className="mute">
            {posts.length === 0
              ? "Write your first one. It stays a draft until you publish it."
              : "Switch filters to see your other posts."}
          </p>
          {posts.length === 0 && (
            <Link href="/studio/posts/new" className="btn">
              Write a post
            </Link>
          )}
        </div>
      ) : (
        <div className="s-table" role="table" aria-label="Posts">
          <div className="s-row s-row--head type caps mute" role="row">
            <span role="columnheader">Title</span>
            <span role="columnheader">Kind</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Edited</span>
          </div>
          {shown.map((p) => (
            <Link key={p.id} href={`/studio/posts/${p.id}`} className="s-row" role="row">
              <span className="s-row__title" role="cell">
                {p.title}
                <span className="s-row__slug type mute">/p/{p.slug}</span>
              </span>
              <span className="type caps" role="cell">
                {p.kind === "image" ? "Image" : "Text"}
              </span>
              <span role="cell">
                <span className={`s-status s-status--${p.status} type caps`}>
                  {p.status === "published" ? "Published" : "Draft"}
                </span>
              </span>
              <span className="type mute" role="cell">
                {shortDate(p.updated_at)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
