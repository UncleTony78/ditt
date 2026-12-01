import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { publicImageUrl } from "@/lib/env";
import { normalizeParagraphs } from "@/lib/paragraphs";
import { DISPLAY_DEFAULTS, type ImageRow, type PostLayout, type TextAlign, type TextSize } from "@/lib/types";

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
 */
export function ArticleView({
  title,
  dek,
  meta,
  body,
  cover,
  kind,
  layout = DISPLAY_DEFAULTS.layout,
  textSize = DISPLAY_DEFAULTS.text_size,
  textAlign = DISPLAY_DEFAULTS.text_align,
}: {
  title: string;
  dek?: string | null;
  meta?: ReactNode;
  body: string;
  cover: ImageRow | null;
  kind: "text" | "image";
  layout?: PostLayout;
  textSize?: TextSize;
  textAlign?: TextAlign;
}) {
  // An image post is its image, so it never hides it.
  const effective: PostLayout = kind === "image" && layout === "none" ? "top" : layout;
  const showCover = cover && effective !== "none";
  const side = showCover && effective === "side";
  const classes = `post post--${side ? "side" : "stack"} post--size-${textSize} post--align-${textAlign}`;

  const figure = showCover ? (
    <figure className="post__cover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={publicImageUrl(cover.path)} alt={cover.alt} width={cover.width ?? undefined} height={cover.height ?? undefined} />
    </figure>
  ) : null;
  const text = body.trim() ? <Prose source={body} /> : null;

  if (side) {
    return (
      <div className={classes}>
        {figure}
        <div className="post__main">
          <ArticleHead title={title} dek={dek} meta={meta} />
          {text}
        </div>
      </div>
    );
  }
  return (
    <div className={classes}>
      <ArticleHead title={title} dek={dek} meta={meta} />
      {figure}
      {text}
    </div>
  );
}
