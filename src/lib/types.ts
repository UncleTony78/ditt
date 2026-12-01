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
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

/** How the cover sits: above the text, beside it, or hidden on the post page. */
export type PostLayout = "top" | "side" | "none";
export type TextSize = "s" | "m" | "l";
export type TextAlign = "left" | "justify";

export const DISPLAY_DEFAULTS = { layout: "top", text_size: "m", text_align: "justify" } as const;

export type PostWithCover =PostRow & { cover: ImageRow | null };
