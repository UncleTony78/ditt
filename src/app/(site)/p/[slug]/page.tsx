import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleHead, Prose } from "@/components/Prose";
import { getPublishedPost, getPublishedPosts } from "@/lib/content";
import { publicImageUrl } from "@/lib/env";
import { pad, readingMinutes, shortDate } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Not found" };
  return {
    title: post.title,
    description: post.dek || undefined,
    openGraph: post.cover ? { images: [publicImageUrl(post.cover.path)] } : undefined,
  };
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();

  const all = await getPublishedPosts();
  const idx = all.findIndex((p) => p.id === post.id);
  const no = idx >= 0 ? all.length - idx : null;
  const newer = idx > 0 ? all[idx - 1] : null;
  const older = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;

  return (
    <article className={`article article--${post.kind}`}>
      <div className="article__strip type">
        <Link href="/" className="back mute">
          ← Index
        </Link>
        {no && <span className="mute">No. {pad(no)}</span>}
      </div>

      <ArticleHead
        title={post.title}
        dek={post.dek}
        meta={
          <>
            <time dateTime={post.published_at ?? undefined}>{post.published_at ? shortDate(post.published_at) : ""}</time>
            {post.kind === "text" && post.body.trim() && <span> · {readingMinutes(post.body)} min read</span>}
          </>
        }
      />

      {post.cover && (
        <figure className="article__figure">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={publicImageUrl(post.cover.path)}
            alt={post.cover.alt}
            width={post.cover.width ?? undefined}
            height={post.cover.height ?? undefined}
          />
        </figure>
      )}

      {post.body && <Prose source={post.body} />}

      <nav className="article__pager type" aria-label="More entries">
        {older ? (
          <Link href={`/p/${older.slug}`} className="pager__link">
            <span className="caps mute">Previous</span>
            <span className="pager__title">{older.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {newer ? (
          <Link href={`/p/${newer.slug}`} className="pager__link pager__link--next">
            <span className="caps mute">Next</span>
            <span className="pager__title">{newer.title}</span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
