import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionOptions, type SuggestionProps } from "@tiptap/suggestion";
import { pageHref } from "@/lib/musings";
import { SuggestionList, type ListHandle, type MenuItem } from "./SuggestionList";

/** What the editor needs from the notebook around it. Kept in a ref so it never goes stale. */
export type EditorContext = {
  pages: () => { id: string; title: string; path: string }[];
  currentId: () => string;
  /** Creates a page (optionally inside the current one) and returns it. */
  createPage: (title: string, inside: boolean) => Promise<{ id: string; title: string } | null>;
  openPage: (id: string) => void;
  pickImage: (insert: (src: string, alt: string) => void) => void;
};

// ── The "/" menu ─────────────────────────────────────────────────
type SlashItem = MenuItem & { keywords?: string; run: (editor: Editor, range: Range, ctx: EditorContext) => void };

const today = () =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

export const SLASH_ITEMS: SlashItem[] = [
  { id: "text", group: "Basic", title: "Text", glyph: "¶", hint: "Plain writing", run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run() },
  { id: "h1", group: "Basic", title: "Heading 1", glyph: "H1", keywords: "title big", run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run() },
  { id: "h2", group: "Basic", title: "Heading 2", glyph: "H2", keywords: "section", run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run() },
  { id: "h3", group: "Basic", title: "Heading 3", glyph: "H3", keywords: "subsection small", run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run() },
  { id: "bullet", group: "Lists", title: "Bulleted list", glyph: "•", keywords: "ul unordered", run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
  { id: "numbered", group: "Lists", title: "Numbered list", glyph: "1.", keywords: "ol ordered", run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
  { id: "todo", group: "Lists", title: "To-do list", glyph: "☐", keywords: "task checkbox check", run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run() },
  { id: "toggle", group: "Lists", title: "Toggle", glyph: "▸", hint: "Content you can fold away", keywords: "details collapse fold", run: (e, r) => e.chain().focus().deleteRange(r).setDetails().run() },
  { id: "quote", group: "Blocks", title: "Quote", glyph: "“", keywords: "blockquote", run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
  { id: "divider", group: "Blocks", title: "Divider", glyph: "—", keywords: "hr line rule", run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
  { id: "code", group: "Blocks", title: "Code", glyph: "</>", keywords: "codeblock snippet", run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run() },
  { id: "table", group: "Blocks", title: "Table", glyph: "▦", hint: "3 × 3 to start", keywords: "grid rows columns", run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  {
    id: "image",
    group: "Blocks",
    title: "Image",
    glyph: "▣",
    hint: "From your library",
    keywords: "picture photo",
    run: (e, r, ctx) => {
      e.chain().focus().deleteRange(r).run();
      ctx.pickImage((src, alt) => e.chain().focus().setImage({ src, alt }).run());
    },
  },
  {
    id: "page",
    group: "Pages",
    title: "Page inside",
    glyph: "▤",
    hint: "A new sub-page, linked here",
    keywords: "subpage child new",
    run: async (e, r, ctx) => {
      e.chain().focus().deleteRange(r).run();
      const page = await ctx.createPage("", true);
      if (page) insertPageLink(e, page.id, "Untitled", true);
    },
  },
  {
    id: "link",
    group: "Pages",
    title: "Link to page",
    glyph: "↗",
    hint: "Or type [[",
    keywords: "mention reference",
    run: (e, r) => e.chain().focus().deleteRange(r).insertContent("[[").run(),
  },
  { id: "date", group: "Pages", title: "Today's date", glyph: "◷", keywords: "time now", run: (e, r) => e.chain().focus().deleteRange(r).insertContent(`${today()} `).run() },
];

function filterSlash(query: string): SlashItem[] {
  const q = query.toLowerCase().trim();
  if (!q) return SLASH_ITEMS;
  return SLASH_ITEMS.filter((i) => `${i.title} ${i.keywords ?? ""} ${i.id}`.toLowerCase().includes(q));
}

export function insertPageLink(editor: Editor, id: string, title: string, ownLine = false) {
  const link = { type: "text", text: title || "Untitled", marks: [{ type: "link", attrs: { href: pageHref(id) } }] };
  if (ownLine) editor.chain().focus().insertContent({ type: "paragraph", content: [link] }).run();
  else editor.chain().focus().insertContent([link, { type: "text", text: " " }]).run();
}

/** Shared popup rendering for both menus. */
function popup<I>(empty: string): SuggestionOptions<I>["render"] {
  return () => {
    let renderer: ReactRenderer<ListHandle> | null = null;
    let unmount: (() => void) | undefined;
    return {
      onStart: (props: SuggestionProps<I>) => {
        renderer = new ReactRenderer(SuggestionList, {
          props: { items: props.items, command: props.command, empty },
          editor: props.editor,
        });
        unmount = props.mount(renderer.element as HTMLElement);
      },
      onUpdate: (props: SuggestionProps<I>) => renderer?.updateProps({ items: props.items, command: props.command, empty }),
      onKeyDown: ({ event }) => {
        if (event.key === "Escape") return false;
        return renderer?.ref?.onKeyDown(event) ?? false;
      },
      onExit: () => {
        unmount?.();
        renderer?.destroy();
        renderer = null;
      },
    };
  };
}

export const SlashCommand = Extension.create<{ getCtx: () => EditorContext }>({
  name: "slashCommand",
  addOptions() {
    // A function, not the object: Tiptap deep-copies plain option objects at setup.
    return { getCtx: () => null as unknown as EditorContext };
  },
  addProseMirrorPlugins() {
    const getCtx = this.options.getCtx;
    return [
      Suggestion<SlashItem>({
        pluginKey: new PluginKey("slash"),
        editor: this.editor,
        char: "/",
        startOfLine: false,
        allowedPrefixes: [" "],
        // No menu inside code, where "/" is just a character.
        allow: ({ editor }) => !editor.isActive("codeBlock") && !editor.isActive("code"),
        items: ({ query }) => filterSlash(query),
        command: ({ editor, range, props }) => props.run(editor, range, getCtx()),
        render: popup<SlashItem>("No block by that name"),
      }),
    ];
  },
});

// ── The "[[" page picker ─────────────────────────────────────────
type PageItem = MenuItem & { pageId?: string; create?: string };

export const PageLinks = Extension.create<{ getCtx: () => EditorContext }>({
  name: "pageLinks",
  addOptions() {
    // A function, not the object: Tiptap deep-copies plain option objects at setup.
    return { getCtx: () => null as unknown as EditorContext };
  },
  addProseMirrorPlugins() {
    const getCtx = this.options.getCtx;
    return [
      Suggestion<PageItem>({
        pluginKey: new PluginKey("pageLinks"),
        editor: this.editor,
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        items: ({ query }) => {
          const q = query.toLowerCase().trim();
          const current = getCtx().currentId();
          const matches = getCtx()
            .pages()
            .filter((p) => p.id !== current && (!q || p.title.toLowerCase().includes(q)))
            .slice(0, 8)
            .map<PageItem>((p) => ({ id: p.id, pageId: p.id, title: p.title || "Untitled", hint: p.path, glyph: "▤" }));
          if (q) matches.push({ id: `create:${q}`, create: query.trim(), title: `New page “${query.trim()}”`, glyph: "+", hint: "Inside this page" });
          return matches;
        },
        command: async ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          if (props.pageId) return insertPageLink(editor, props.pageId, props.title);
          if (props.create) {
            const page = await getCtx().createPage(props.create, true);
            if (page) insertPageLink(editor, page.id, page.title);
          }
        },
        render: popup<PageItem>("Type a page name"),
      }),
    ];
  },
});
