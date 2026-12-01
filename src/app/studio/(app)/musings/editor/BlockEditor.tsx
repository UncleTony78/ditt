"use client";

import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { normalizeParagraphs } from "@/lib/paragraphs";
import { PAGE_LINK } from "@/lib/musings";
import { PageLinks, SlashCommand, type EditorContext } from "./extensions";

type Props = {
  /** Markdown to start from. The editor owns the content after that. */
  initial: string;
  ctx: { current: EditorContext };
  onChange: (markdown: string) => void;
  /** Hands the editor to the notebook (for dictation), and null when it goes away. */
  onReady?: (editor: Editor | null) => void;
  autofocus?: boolean;
};

export function BlockEditor({ initial, ctx, onChange, onReady, autofocus }: Props) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    autofocus: autofocus ? "end" : false,
    content: normalizeParagraphs(initial),
    contentType: "markdown",
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
        dropcursor: { color: "currentColor", width: 2 },
      }),
      Markdown.configure({ indentation: { style: "space", size: 2 } }),
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ node, editor: e }) => {
          if (node.type.name === "heading") return `Heading ${node.attrs.level}`;
          if (node.type.name === "detailsSummary") return "Toggle";
          return e.isEmpty ? "Type '/' for blocks, '[[' to link a page, or just write" : "Type '/' for blocks";
        },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Details.configure({ persist: true, HTMLAttributes: { class: "toggle" } }),
      DetailsSummary,
      DetailsContent,
      Image.configure({ HTMLAttributes: { loading: "lazy" } }),
      SlashCommand.configure({ getCtx: () => ctx.current }),
      PageLinks.configure({ getCtx: () => ctx.current }),
    ],
    editorProps: {
      attributes: { class: "be prose", "aria-label": "Page content", spellcheck: "true" },
      // Page links open the page; other links open with Ctrl/⌘ + click.
      handleClick: (_view, _pos, event) => {
        const a = (event.target as HTMLElement | null)?.closest("a");
        const href = a?.getAttribute("href") ?? "";
        if (!href) return false;
        const page = PAGE_LINK.exec(href);
        if (page) {
          event.preventDefault();
          ctx.current.openPage(page[1]);
          return true;
        }
        if (event.metaKey || event.ctrlKey) {
          window.open(href, "_blank", "noopener,noreferrer");
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.getMarkdown()),
  });

  useEffect(() => {
    if (!editor) return;
    onReady?.(editor);
    return () => onReady?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  if (!editor) return <div className="be be--loading prose" aria-hidden="true" />;

  return (
    <div className="be-wrap">
      <BlockHandle editor={editor} />
      <EditorContent editor={editor} />
      <TextMenu editor={editor} />
      <TableMenu editor={editor} />
    </div>
  );
}

// ── Floating menu for selected text ──────────────────────────────
function TextMenu({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState("");
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
    }),
  });

  function applyLink() {
    const href = url.trim();
    if (!href) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else if (/^(https?:\/\/|mailto:|\/)/i.test(href) || /^[\w-]+\.[\w.-]+/.test(href)) {
      editor.chain().focus().extendMarkRange("link").setLink({ href: /^[\w-]+\.[\w.-]+/.test(href) && !/^https?:/i.test(href) ? `https://${href}` : href }).run();
    }
    setLinking(false);
  }

  const btn = (label: string, active: boolean, run: () => void, glyph: React.ReactNode) => (
    <button type="button" className="bm__btn" aria-label={label} title={label} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {glyph}
    </button>
  );

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="textMenu"
      className="bm"
      options={{ placement: "top", offset: 8 }}
      shouldShow={({ editor: e, from, to }) =>
        from !== to && !(e.state.selection instanceof NodeSelection) && !e.isActive("codeBlock") && !e.isActive("image")
      }
    >
      {linking ? (
        <form
          className="bm__link"
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
        >
          <input
            className="bm__input"
            autoFocus
            placeholder="Paste a link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setLinking(false)}
          />
          <button type="submit" className="bm__btn">
            OK
          </button>
        </form>
      ) : (
        <>
          {btn("Bold (Ctrl+B)", state.bold, () => editor.chain().focus().toggleBold().run(), <b>B</b>)}
          {btn("Italic (Ctrl+I)", state.italic, () => editor.chain().focus().toggleItalic().run(), <i>I</i>)}
          {btn("Strikethrough", state.strike, () => editor.chain().focus().toggleStrike().run(), <s>S</s>)}
          {btn("Inline code", state.code, () => editor.chain().focus().toggleCode().run(), "</>")}
          {btn("Link", state.link, () => {
            setUrl(editor.getAttributes("link").href ?? "");
            setLinking(true);
          }, "Link")}
          <span className="bm__sep" />
          {btn("Heading 1", state.h1, () => editor.chain().focus().toggleHeading({ level: 1 }).run(), "H1")}
          {btn("Heading 2", state.h2, () => editor.chain().focus().toggleHeading({ level: 2 }).run(), "H2")}
          {btn("Heading 3", state.h3, () => editor.chain().focus().toggleHeading({ level: 3 }).run(), "H3")}
        </>
      )}
    </BubbleMenu>
  );
}

// ── Table controls, shown below a table while the cursor is in it ─
function TableMenu({ editor }: { editor: Editor }) {
  const act = (label: string, run: () => void) => (
    <button type="button" className="bm__btn bm__btn--text" onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  );
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="tableMenu"
      className="bm bm--table"
      options={{ placement: "bottom-start", offset: 8 }}
      shouldShow={({ editor: e }) => e.isEditable && e.isActive("table")}
      getReferencedVirtualElement={() => {
        const { $from } = editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === "table") {
            const dom = editor.view.nodeDOM($from.before(d)) as HTMLElement | null;
            if (dom) return { getBoundingClientRect: () => dom.getBoundingClientRect() };
          }
        }
        return null;
      }}
    >
      {act("+ Row", () => editor.chain().focus().addRowAfter().run())}
      {act("+ Column", () => editor.chain().focus().addColumnAfter().run())}
      {act("− Row", () => editor.chain().focus().deleteRow().run())}
      {act("− Column", () => editor.chain().focus().deleteColumn().run())}
      {act("Header", () => editor.chain().focus().toggleHeaderRow().run())}
      <span className="bm__sep" />
      {act("Delete table", () => editor.chain().focus().deleteTable().run())}
    </BubbleMenu>
  );
}

// ── The ⋮⋮ handle beside each block: drag to move, click for options ─
type Hover = { pos: number; top: number };

const TURN_INTO: { label: string; run: (e: Editor) => void }[] = [
  { label: "Text", run: (e) => e.chain().focus().clearNodes().run() },
  { label: "Heading 1", run: (e) => e.chain().focus().clearNodes().setHeading({ level: 1 }).run() },
  { label: "Heading 2", run: (e) => e.chain().focus().clearNodes().setHeading({ level: 2 }).run() },
  { label: "Heading 3", run: (e) => e.chain().focus().clearNodes().setHeading({ level: 3 }).run() },
  { label: "Bulleted list", run: (e) => e.chain().focus().clearNodes().toggleBulletList().run() },
  { label: "Numbered list", run: (e) => e.chain().focus().clearNodes().toggleOrderedList().run() },
  { label: "To-do list", run: (e) => e.chain().focus().clearNodes().toggleTaskList().run() },
  { label: "Quote", run: (e) => e.chain().focus().clearNodes().toggleBlockquote().run() },
];

function BlockHandle({ editor }: { editor: Editor }) {
  const [hover, setHover] = useState<Hover | null>(null);
  const [menu, setMenu] = useState<Hover | null>(null);

  useEffect(() => {
    const view = editor.view;
    const wrap = view.dom.closest(".be-wrap") as HTMLElement | null;
    if (!wrap) return;

    const onMove = (e: MouseEvent) => {
      if (menu) return;
      const box = view.dom.getBoundingClientRect();
      const hit = view.posAtCoords({ left: box.left + 16, top: e.clientY });
      if (!hit) return;
      const $pos = view.state.doc.resolve(hit.pos);
      const pos = $pos.depth >= 1 ? $pos.before(1) : hit.inside >= 0 ? hit.inside : -1;
      const node = pos >= 0 ? view.state.doc.nodeAt(pos) : null;
      const dom = pos >= 0 ? (view.nodeDOM(pos) as HTMLElement | null) : null;
      if (!node || !dom || !(dom instanceof HTMLElement)) return;
      const r = dom.getBoundingClientRect();
      const line = Math.min(r.height, parseFloat(getComputedStyle(dom).lineHeight) || 26);
      setHover({ pos, top: r.top - wrap.getBoundingClientRect().top + line / 2 - 12 });
    };
    const onLeave = () => !menu && setHover(null);
    const onType = () => setHover(null);

    wrap.addEventListener("mousemove", onMove);
    wrap.addEventListener("mouseleave", onLeave);
    view.dom.addEventListener("keydown", onType);
    return () => {
      wrap.removeEventListener("mousemove", onMove);
      wrap.removeEventListener("mouseleave", onLeave);
      view.dom.removeEventListener("keydown", onType);
    };
  }, [editor, menu]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".bh-menu, .bh")) setMenu(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const target = menu ?? hover;
  if (!target) return null;
  const node = editor.state.doc.nodeAt(target.pos);
  if (!node) return null;

  // Put the cursor inside the block so "turn into" commands act on it.
  const selectInside = () => editor.chain().focus().setTextSelection(target.pos + 1).run();

  function addBelow() {
    const n = editor.state.doc.nodeAt(target!.pos);
    if (!n) return;
    if (n.type.name === "paragraph" && n.content.size === 0) {
      editor.chain().focus().setTextSelection(target!.pos + 1).insertContent("/").run();
    } else {
      const after = target!.pos + n.nodeSize;
      editor.chain().focus().insertContentAt(after, { type: "paragraph" }).setTextSelection(after + 1).insertContent("/").run();
    }
    setHover(null);
  }

  function onDragStart(e: React.DragEvent) {
    startBlockDrag(editor.view, target!.pos, e.dataTransfer);
    setMenu(null);
  }

  return (
    <>
      <div className="bh" style={{ top: target.top }}>
        <button type="button" className="bh__btn" aria-label="Add a block below" title="Add below" onClick={addBelow}>
          +
        </button>
        <button
          type="button"
          className="bh__btn bh__grip"
          aria-label="Drag to move, click for options"
          title="Drag to move · click for options"
          draggable
          onDragStart={onDragStart}
          onDragEnd={() => setHover(null)}
          onClick={() => setMenu(menu ? null : target)}
        >
          ⋮⋮
        </button>
      </div>
      {menu && (
        <div className="bh-menu" style={{ top: menu.top + 28 }} role="menu">
          <p className="bh-menu__label">Turn into</p>
          {TURN_INTO.map((t) => (
            <button
              key={t.label}
              type="button"
              role="menuitem"
              className="bh-menu__item"
              onClick={() => {
                selectInside();
                t.run(editor);
                setMenu(null);
              }}
            >
              {t.label}
            </button>
          ))}
          <span className="bh-menu__sep" />
          <button
            type="button"
            role="menuitem"
            className="bh-menu__item"
            onClick={() => {
              editor.chain().focus().insertContentAt(menu.pos + node.nodeSize, node.toJSON()).run();
              setMenu(null);
            }}
          >
            Duplicate
          </button>
          <button
            type="button"
            role="menuitem"
            className="bh-menu__item"
            onClick={() => {
              editor.chain().focus().deleteRange({ from: menu.pos, to: menu.pos + node.nodeSize }).run();
              setMenu(null);
              setHover(null);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Starts a native drag of one top-level block. ProseMirror's own drop handling
 * then moves it: this is the same mechanism Tiptap's drag handle uses.
 */
function startBlockDrag(view: Editor["view"], pos: number, data: DataTransfer) {
  const sel = NodeSelection.create(view.state.doc, pos);
  view.dispatch(view.state.tr.setSelection(sel));
  view.dragging = { slice: sel.content(), move: true };
  const dom = view.nodeDOM(pos);
  if (dom instanceof HTMLElement) data.setDragImage(dom, 0, 0);
  data.effectAllowed = "move";
  data.setData("text/plain", sel.node.textContent);
}
