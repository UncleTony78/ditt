/** Musings: a private notebook. Shared types for the studio UI, actions and AI route. */

export type NoteCategory = { id: string; name: string; position: number; created_at: string };

export type MapNode = { label: string; children?: MapNode[] };

export type Note = {
  id: string;
  category_id: string | null;
  title: string;
  body: string;
  map: MapNode | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
};

/** The model behind the notebook's assistant. Change it here. */
export const MUSINGS_MODEL = "gpt-5.5";

export const AI_ACTIONS = {
  map: { label: "Map it", hint: "Turn this note into a mind map" },
  expand: { label: "Expand", hint: "Develop the ideas further" },
  sharpen: { label: "Sharpen", hint: "Tighten and clarify the writing" },
  questions: { label: "Questions", hint: "Questions worth answering next" },
  connect: { label: "Connect", hint: "Links to your other notes" },
  actions: { label: "Next steps", hint: "Turn session feedback into actions" },
} as const;

export type AiAction = keyof typeof AI_ACTIONS | "chat";
