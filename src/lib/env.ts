export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** True when Supabase keys are present. Without them the public site shows sample content. */
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export function publicImageUrl(path: string): string {
  if (path.startsWith("/")) return path; // local sample asset
  return `${SUPABASE_URL}/storage/v1/object/public/media/${path}`;
}
