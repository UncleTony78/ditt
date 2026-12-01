import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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
          img: ({ src, alt }) => (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={typeof src === "string" ? src : ""} alt={alt ?? ""} loading="lazy" />
              {alt ? <figcaption>{alt}</figcaption> : null}
            </figure>
          ),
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
        {source}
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
