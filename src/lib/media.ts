import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Identifies an image by its first bytes rather than trusting the browser-supplied type. */
export function sniffImage(buf: Uint8Array): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.slice(a, b));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && /avif|avis/.test(ascii(8, 12))) return "image/avif";
  return null;
}

type Meta = {
  alt: string;
  source: "upload" | "generated";
  prompt?: string;
  model?: string;
  in_gallery: boolean;
  width?: number;
  height?: number;
};

type Result = { ok: true; id: string; path: string } | { ok: false; error: string };

/** Writes bytes to the "media" bucket and records them. Caller must have verified ownership. */
export async function storeImageBytes(supabase: SupabaseClient, bytes: Uint8Array, meta: Meta): Promise<Result> {
  if (bytes.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: "Images must be 10 MB or smaller." };
  const mime = sniffImage(bytes);
  if (!mime) return { ok: false, error: "That file isn't a JPEG, PNG, WebP, AVIF or GIF image." };

  const now = new Date();
  const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.${MIME_EXT[mime]}`;
  const up = await supabase.storage
    .from("media")
    .upload(path, bytes, { contentType: mime, upsert: false, cacheControl: "31536000" });
  if (up.error) return { ok: false, error: "Upload failed. Try again." };

  const dim = (n?: number) => (n && n > 0 && n <= 10000 ? Math.round(n) : null);
  const { data, error } = await supabase
    .from("images")
    .insert({
      path,
      alt: meta.alt.trim().slice(0, 500),
      source: meta.source,
      prompt: meta.prompt?.slice(0, 2000) ?? null,
      model: meta.model?.slice(0, 200) ?? null,
      in_gallery: meta.in_gallery,
      width: dim(meta.width),
      height: dim(meta.height),
    })
    .select("id")
    .single();

  if (error) {
    await supabase.storage.from("media").remove([path]);
    return { ok: false, error: "Couldn't record the image. Try again." };
  }
  return { ok: true, id: data.id as string, path };
}
