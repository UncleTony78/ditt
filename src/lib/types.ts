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
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PostWithCover = PostRow & { cover: ImageRow | null };
