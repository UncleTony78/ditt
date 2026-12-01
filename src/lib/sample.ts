import { DISPLAY_DEFAULTS, type ImageRow, type PostWithCover } from "@/lib/types";

/**
 * SAMPLE CONTENT — shown only while Supabase is not connected (no env keys).
 * It exists so the layout can be previewed. It is never written to the database
 * and disappears the moment NEXT_PUBLIC_SUPABASE_URL / ANON_KEY are set.
 */

const base = {
  cover_image_id: null,
  cover: null,
  status: "published" as const,
  ...DISPLAY_DEFAULTS,
};

function post(
  n: number,
  slug: string,
  title: string,
  dek: string,
  date: string,
  body: string,
): PostWithCover {
  return {
    ...base,
    id: `sample-${n}`,
    slug,
    kind: "text",
    title,
    dek,
    body,
    published_at: date,
    created_at: date,
    updated_at: date,
  };
}

export const SAMPLE_POSTS: PostWithCover[] = [
  post(
    4,
    "sample-on-starting",
    "On starting before you are ready",
    "Sample post. Replace it by connecting Supabase and publishing from the studio.",
    "2026-11-28T09:00:00Z",
    `This is sample text so you can judge the reading column before your own writing is in.

The body is set in a serif at a comfortable measure, around sixty-five characters a line. Headings, quotes, lists and images below show how each element sits on the page.

## A section heading

Paragraphs keep a steady rhythm. **Bold** and *italic* work as you'd expect, and [links](/) are underlined so they read as links without colour.

> A pulled quote sits between hairlines, set a little larger, the way a newspaper sets a quote in the column.

- Lists stay simple.
- Each item gets room to breathe.
- Nothing decorative competes with the words.

### A smaller heading

Code, when it shows up, is set in the typewriter face:

\`\`\`
const ditt = "a one-person publication";
\`\`\`

That's the whole system. Everything else is your writing.`,
  ),
  post(
    3,
    "sample-notes-on-attention",
    "Notes on attention",
    "Sample post. A short piece to show how the index lists entries.",
    "2026-11-14T09:00:00Z",
    `Sample text. Write here from the studio and it replaces this.

Attention is the only thing worth spending carefully.`,
  ),
  post(
    2,
    "sample-the-city-at-six",
    "The city at six in the morning",
    "Sample post.",
    "2026-10-30T09:00:00Z",
    `Sample text. Your published posts appear in this list, newest first.`,
  ),
  post(
    1,
    "sample-first-entry",
    "First entry",
    "Sample post.",
    "2026-10-02T09:00:00Z",
    `Sample text.`,
  ),
];

export const SAMPLE_IMAGES: ImageRow[] = [];
