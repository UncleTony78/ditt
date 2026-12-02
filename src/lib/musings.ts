/** Musings: a private notebook of pages inside pages. Shared types for the UI, actions and AI route. */

export type MapNode = { label: string; children?: MapNode[] };

export type Note = {
  id: string;
  parent_id: string | null;
  position: number;
  title: string;
  /** Markdown. The block editor reads and writes it. */
  body: string;
  map: MapNode | null;
  pinned: boolean;
  /** Set while the page has a private read-only link (/s/<token>). */
  share_token?: string | null;
  created_at: string;
  updated_at: string;
};

/** The model behind the notebook's assistant. Change it here. */
export const MUSINGS_MODEL = "gpt-5.5";

export const AI_ACTIONS = {
  map: { label: "Map it", hint: "Turn this page into a mind map" },
  expand: { label: "Expand", hint: "Develop the ideas further" },
  sharpen: { label: "Sharpen", hint: "Tighten and clarify the writing" },
  questions: { label: "Questions", hint: "Questions worth answering next" },
  connect: { label: "Connect", hint: "Links to your other pages" },
  actions: { label: "Next steps", hint: "Turn session feedback into actions" },
} as const;

export type AiAction = keyof typeof AI_ACTIONS | "chat";

/** Links between pages are ordinary Markdown links to this address. */
export const pageHref = (id: string) => `/studio/musings?note=${id}`;
export const PAGE_LINK = /\/studio\/musings\?note=([0-9a-f-]{36})/i;

/** A change the brainstorm assistant makes to the open page. */
export type BrainstormAction = {
  type: "set_title" | "replace_page" | "append_to_page" | "create_subpage";
  title: string;
  markdown: string;
};
