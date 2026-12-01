import Link from "next/link";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { publicImageUrl } from "@/lib/env";
import { normalizeParagraphs } from "@/lib/paragraphs";
import { shortDate } from "@/lib/format";
import {
  DISPLAY_DEFAULTS,
  type ImageRow,
  type PostLayout,
  type PostLink,
  type Sidebar,
  type Spacing,
  type TextAlign,
  type TextSize,
} from "@/lib/types";

/** Inline image placement, set through the Markdown image title: ![alt](url "left"). */
const PLACEMENTS = new Set(["left", "right", "full"]);

/**
 * Renders post bodies. Raw HTML in markdown is ignored (react-markdown's default),
 * and react-markdown's default URL transform drops javascript: and other unsafe links.
 * Used by the public post page and the studio preview, so both look identical.
 */
export function Prose({ source }: { source: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            const external = href ? /^https?:\/\//.test(href) : false;
            return (
              <a href={href} {...(external ? { rel: "noopener noreferrer nofollow", target: "_blank" } : {})}>
                {children}
              </a>
            );
          },
          img: ({ src, alt, title }) => {
            const place = title && PLACEMENTS.has(title) ? title : "full";
            return (
              <figure className={`prose__fig prose__fig--${place}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={typeof src === "string" ? src : ""} alt={alt ?? ""} loading="lazy" />
              </figure>
            );
          },
          // An image on its own line becomes a figure; don't wrap it in <p>.
          p: ({ node, children }) => {
            const only = node?.children.length === 1 && node.children[0].type === "element" && node.children[0].tagName === "img";
            return only ? <>{children}</> : <p>{children}</p>;
          },
          table: ({ children }) => (
            <div className="prose__table">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {normalizeParagraphs(source)}
      </ReactMarkdown>
    </div>
  );
}

/** The title block of a post: shared by the public page and the studio preview. */
export function ArticleHead({ title, dek, meta }: { title: string; dek?: string | null; meta?: ReactNode }) {
  return (
    <header className="article__head">
      <h1 className="article__title">{title}</h1>
      {dek && <p className="article__dek">{dek}</p>}
      <p className="article__byline type mute">
        By anthony.{meta ? <> · {meta}</> : null}
      </p>
    </header>
  );
}

/**
 * The whole post as readers see it. The public page and the studio preview both
 * render this, so what you set in the editor is exactly what appears on the site.
 *
 * Layouts: top (cover above), wide (wide cover above a narrow column),
 * side (cover beside the text), none (text only). The sidebar of other posts sits
 * left or right of the text; with the side layout it moves below, to keep the text wide enough.
 */
export function ArticleView({
  title,
  dek,
  meta,
  body,
  cover,
  kind,
  strip,
  footer,
  aside,
  layout = DISPLAY_DEFAULTS.layout,
  textSize = DISPLAY_DEFAULTS.text_size,
  textAlign = DISPLAY_DEFAULTS.text_align,
  sidebar = DISPLAY_DEFAULTS.sidebar,
  spacing = DISPLAY_DEFAULTS.spacing,
}: {
  title: string;
  dek?: string | null;
  meta?: ReactNode;
  body: string;
  cover: ImageRow | null;
  kind: "text" | "image";
  /** Small line above the title (back link, number). */
  strip?: ReactNode;
  /** Below the text (previous / next). */
  footer?: ReactNode;
  /** The sidebar's content; shown only when `sidebar` isn't "none". */
  aside?: ReactNode;
  layout?: PostLayout;
  textSize?: TextSize;
  textAlign?: TextAlign;
  sidebar?: Sidebar;
  spacing?: Spacing;
}) {
  // No cover means there's nothing to place, so every layout reads as text only.
  // An image post is its image, so it never hides it.
  let effective: PostLayout = layout;
  if (!cover) effective = "none";
  else if (kind === "image" && layout === "none") effective = "top";
  const withAside = sidebar !== "none" && aside ? sidebar : "none";

  const classes = [
    "post",
    `post--${effective}`,
    `post--aside-${withAside}`,
    `post--size-${textSize}`,
    `post--align-${textAlign}`,
    `post--space-${spacing}`,
  ].join(" ");

  const figure =
    cover && effective !== "none" ? (
      <figure className="post__cover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={publicImageUrl(cover.path)} alt={cover.alt} width={cover.width ?? undefined} height={cover.height ?? undefined} />
      </figure>
    ) : null;
  const head = <ArticleHead title={title} dek={dek} meta={meta} />;
  const text = body.trim() ? <Prose source={body} /> : null;

  return (
    <div className={classes}>
      {strip && <div className="post__strip type">{strip}</div>}
      {effective === "wide" && figure}
      <div className="post__body">
        <div className="post__main">
          {effective === "side" ? (
            <div className="post__split">
              {figure}
              <div>
                {head}
                {text}
              </div>
            </div>
          ) : (
            <>
              {head}
              {effective === "top" && figure}
              {text}
            </>
          )}
          {footer}
        </div>
        {withAside !== "none" && <aside className="post__aside">{aside}</aside>}
      </div>
    </div>
  );
}

/** The sidebar: the newest posts, with this one marked, and ways back to everything else. */
export function MorePosts({ posts, currentId }: { posts: PostLink[]; currentId?: string }) {
  if (posts.length === 0) return null;
  return (
    <nav className="more type" aria-label="More posts">
      <p className="more__label caps mute">More writing</p>
      <ol className="more__list">
        {posts.map((p) => (
          <li key={p.id}>
            <Link href={`/p/${p.slug}`} className="more__link" aria-current={p.id === currentId ? "page" : undefined}>
              <span className="more__title">{p.title}</span>
              <span className="more__meta mute">
                {shortDate(p.published_at)}
                {p.kind === "image" ? " · Image" : ""}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="more__all">
        <Link href="/">All writing →</Link>
        <Link href="/images">Images →</Link>
      </p>
    </nav>
  );
}
