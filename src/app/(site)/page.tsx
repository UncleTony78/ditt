import Link from "next/link";
import { getPublishedPosts } from "@/lib/content";
import { publicImageUrl } from "@/lib/env";
import { pad, readingMinutes, shortDate } from "@/lib/format";
import type { PostWithCover } from "@/lib/types";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "text", label: "Text" },
  { key: "image", label: "Image" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

export default async function IndexPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const filter: FilterKey = show === "text" || show === "image" ? show : "all";
  const all = await getPublishedPosts();
  const numbered = all.map((p, i) => ({ post: p, no: all.length - i }));
  const list = filter === "all" ? numbered : numbered.filter(({ post }) => post.kind === filter);

  if (all.length === 0) {
    return (
      <section className="empty">
        <h1 className="empty__title">Nothing published yet.</h1>
        <p className="empty__body mute">New writing will appear here first.</p>
      </section>
    );
  }

  const [lead, ...rest] = list;
  const byYear = groupByYear(rest);

  return (
    <>
      <h1 className="sr-only">Writing by anthony.</h1>

      <div className="filters type" role="group" aria-label="Filter entries">
        <span className="caps mute">Show</span>
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/" : `/?show=${f.key}`}
            className="filter caps"
            aria-current={filter === f.key ? "true" : undefined}
            scroll={false}
          >
            {f.label}
          </Link>
        ))}
        <span className="filters__count mute">
          {list.length} {list.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      {lead ? <Lead post={lead.post} no={lead.no} /> : <p className="empty__body mute">No entries of this kind yet.</p>}

      {byYear.map(([year, rows]) => (
        <section key={year} className="year" aria-labelledby={`y-${year}`}>
          <h2 id={`y-${year}`} className="year__label type">
            {year}
          </h2>
          <div className="ledger" role="table" aria-label={`Entries from ${year}`}>
            <div className="ledger__head type caps mute" role="row">
              <span role="columnheader">No.</span>
              <span role="columnheader">Title</span>
              <span role="columnheader">Kind</span>
              <span role="columnheader">Date</span>
            </div>
            {rows.map(({ post, no }) => (
              <Entry key={post.id} post={post} no={no} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function Lead({ post, no }: { post: PostWithCover; no: number }) {
  return (
    <article className={`lead${post.cover ? " lead--image" : ""}`}>
      <Link href={`/p/${post.slug}`} className="lead__link">
        <div className="lead__meta type">
          <span className="lead__no">No. {pad(no)}</span>
          <span className="caps">Latest</span>
          <span>{shortDate(post.published_at)}</span>
          {post.kind === "text" && <span className="mute">{readingMinutes(post.body)} min read</span>}
        </div>
        <h2 className="lead__title">{post.title}</h2>
        {post.dek && <p className="lead__dek">{post.dek}</p>}
        {post.cover && (
          <figure className="lead__figure">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicImageUrl(post.cover.path)} alt={post.cover.alt} width={post.cover.width ?? undefined} height={post.cover.height ?? undefined} />
          </figure>
        )}
        <span className="lead__more type caps">Read</span>
      </Link>
    </article>
  );
}

function Entry({ post, no }: { post: PostWithCover; no: number }) {
  return (
    <Link href={`/p/${post.slug}`} className="entry" role="row">
      <span className="entry__no type" role="cell">
        {pad(no)}
      </span>
      <span className="entry__main" role="cell">
        <span className="entry__title">{post.title}</span>
        {post.dek && <span className="entry__dek">{post.dek}</span>}
      </span>
      <span className="entry__kind type caps" role="cell">
        {post.kind === "image" ? "Image" : "Text"}
      </span>
      <span className="entry__date type" role="cell">
        {shortDate(post.published_at)}
      </span>
      {post.cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="entry__thumb" src={publicImageUrl(post.cover.path)} alt="" loading="lazy" />
      )}
    </Link>
  );
}

function groupByYear(rows: { post: PostWithCover; no: number }[]) {
  const map = new Map<string, { post: PostWithCover; no: number }[]>();
  for (const r of rows) {
    const y = r.post.published_at ? String(new Date(r.post.published_at).getUTCFullYear()) : "Undated";
    if (!map.has(y)) map.set(y, []);
    map.get(y)!.push(r);
  }
  return [...map.entries()];
}
