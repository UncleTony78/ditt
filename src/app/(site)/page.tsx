import Link from "next/link";
import { getGalleryImages, getPublishedPosts } from "@/lib/content";
import { publicImageUrl } from "@/lib/env";
import { excerpt, pad, readingMinutes, shortDate } from "@/lib/format";
import type { ImageRow, PostWithCover } from "@/lib/types";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "text", label: "Text" },
  { key: "image", label: "Image" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];
type Numbered = { post: PostWithCover; no: number };

export default async function IndexPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const filter: FilterKey = show === "text" || show === "image" ? show : "all";
  const [all, images] = await Promise.all([getPublishedPosts(), getGalleryImages()]);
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

      <div className="front">
        <div className="front__main">
          {lead ? <Lead post={lead.post} no={lead.no} /> : <p className="empty__body mute front__none">No entries of this kind yet.</p>}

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
        </div>

        <aside className="front__aside" aria-label="Contents">
          <Contents rows={numbered} />
          {images.length > 0 && <LatestImages images={images} />}
        </aside>
      </div>
    </>
  );
}

function Lead({ post, no }: { post: PostWithCover; no: number }) {
  const opening = excerpt(post.body, post.cover ? 60 : 90);
  return (
    <article className={`lead${post.cover ? " lead--image" : ""}`}>
      <Link href={`/p/${post.slug}`} className="lead__link">
        {post.cover && (
          <figure className="lead__figure">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicImageUrl(post.cover.path)} alt={post.cover.alt} width={post.cover.width ?? undefined} height={post.cover.height ?? undefined} />
          </figure>
        )}
        <div className="lead__text">
          <div className="lead__meta type">
            <span className="lead__no">No. {pad(no)}</span>
            <span className="caps">Latest</span>
            <span>{shortDate(post.published_at)}</span>
          </div>
          <h2 className="lead__title">{post.title}</h2>
          {post.dek && <p className="lead__dek">{post.dek}</p>}
          {opening && <p className="lead__excerpt">{opening}</p>}
          <span className="lead__more type caps">
            Read{post.kind === "text" && post.body.trim() ? ` · ${readingMinutes(post.body)} min` : ""}
          </span>
        </div>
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

/** The sidebar's table of contents: every entry, newest first, numbered. */
function Contents({ rows }: { rows: Numbered[] }) {
  const words = rows.reduce((n, { post }) => n + (post.body.trim() ? post.body.trim().split(/\s+/).length : 0), 0);
  const first = rows.at(-1)?.post.published_at;
  return (
    <section className="side-block type" aria-labelledby="contents-h">
      <h2 id="contents-h" className="side-block__label caps mute">
        Contents
      </h2>
      <ol className="contents">
        {rows.slice(0, 12).map(({ post, no }) => (
          <li key={post.id}>
            <Link href={`/p/${post.slug}`} className="contents__link">
              <span className="contents__no mute">{pad(no)}</span>
              <span className="contents__title">{post.title}</span>
            </Link>
          </li>
        ))}
      </ol>
      <dl className="tally">
        <div>
          <dt className="mute">Entries</dt>
          <dd>{rows.length}</dd>
        </div>
        <div>
          <dt className="mute">Words</dt>
          <dd>{words.toLocaleString("en-GB")}</dd>
        </div>
        {first && (
          <div>
            <dt className="mute">Since</dt>
            <dd>{shortDate(first)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function LatestImages({ images }: { images: ImageRow[] }) {
  // Fill the grid evenly: 6 in threes, 4 in twos, otherwise one row.
  const total = images.length;
  const count = total >= 6 ? 6 : total >= 4 ? 4 : total;
  const cols = count === 6 ? 3 : count === 4 ? 2 : count;
  const shown = images.slice(0, count);
  return (
    <section className="side-block type" aria-labelledby="images-h">
      <h2 id="images-h" className="side-block__label caps mute">
        From the images
      </h2>
      <Link
        href="/images"
        className="side-plates"
        style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        aria-label={`See all ${total} images`}
      >
        {shown.map((img) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={img.id} src={publicImageUrl(img.path)} alt="" loading="lazy" />
        ))}
      </Link>
      <p className="side-block__more">
        <Link href="/images">All {total} images →</Link>
      </p>
    </section>
  );
}

function groupByYear(rows: Numbered[]) {
  const map = new Map<string, Numbered[]>();
  for (const r of rows) {
    const y = r.post.published_at ? String(new Date(r.post.published_at).getUTCFullYear()) : "Undated";
    if (!map.has(y)) map.set(y, []);
    map.get(y)!.push(r);
  }
  return [...map.entries()];
}
