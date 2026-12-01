export type ImageRow = {
  id: string;
  path: string;
  alt: string;
  width: number | null;
  height: number | null;
  source: "upload" | "generated";
  prompt: string | null;
  model: string | null;
  in_gallery: boolean;
  created_at: string;
};

export type PostRow = {
  id: string;
  slug: string;
  kind: "text" | "image";
  title: string;
  dek: string;
  body: string;
  cover_image_id: string | null;
  status: "draft" | "published";
  layout: PostLayout;
  text_size: TextSize;
  text_align: TextAlign;
  sidebar: Sidebar;
  spacing: Spacing;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * How a post is laid out on its page.
 * top: classic, cover above the text · wide: a wide cover above a narrow column
 * side: cover beside the text · none: text only
 */
export type PostLayout = "top" | "wide" | "side" | "none";
export type TextSize = "s" | "m" | "l";
export type TextAlign = "left" | "justify";
/** Where the list of other posts sits next to the text. */
export type Sidebar = "none" | "left" | "right";
/** Space between lines and paragraphs. */
export type Spacing = "tight" | "normal" | "airy";

export const DISPLAY_DEFAULTS = {
  layout: "top",
  text_size: "m",
  text_align: "justify",
  sidebar: "right",
  spacing: "normal",
} as const;

/** The little a sidebar needs to link to another post. */
export type PostLink = { id: string; slug: string; title: string; kind: "text" | "image"; published_at: string | null };

export type PostWithCover = PostRow & { cover: ImageRow | null };
