"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Prose } from "@/components/Prose";
import { AI_ACTIONS, type AiAction, type MapNode, type Note, type NoteCategory } from "@/lib/musings";
import { ConfirmDialog } from "../Editor";
import { format, type Edit, type FormatCommand } from "../format";
import { createCategory, createNote, deleteCategory, deleteNote, renameCategory, updateNote } from "./actions";

type View = "write" | "read" | "map";
type Turn = { id: number; role: "user" | "assistant"; content: string; action?: AiAction };
type Save = "idle" | "saving" | "saved" | "error";

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export function Musings({
  initialCategories,
  initialNotes,
  initialNoteId,
  aiReady,
}: {
  initialCategories: NoteCategory[];
  initialNotes: Note[];
  initialNoteId: string | null;
  aiReady: boolean;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState<string | null>(
    initialNoteId && initialNotes.some((n) => n.id === initialNoteId) ? initialNoteId : (initialNotes[0]?.id ?? null),
  );
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<View>("write");
  const [aiOpen, setAiOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const [save, setSave] = useState<Save>("idle");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<null | { kind: "note" | "category"; id: string; name: string }>(null);
  const [, startTransition] = useTransition();

  const active = notes.find((n) => n.id === activeId) ?? null;
  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name;

  // Keep the URL in step with the open note, so a reload comes back to it.
  useEffect(() => {
    const url = activeId ? `/studio/musings?note=${activeId}` : "/studio/musings";
    window.history.replaceState(null, "", url);
  }, [activeId]);

  // ── Saving: debounce edits, flush on switch and on leave ───────
  const pending = useRef<Map<string, Partial<Note>>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const batch = [...pending.current.entries()];
    pending.current.clear();
    if (batch.length === 0) return;
    setSave("saving");
    Promise.all(
      batch.map(async ([id, patch]) => {
        const res = await updateNote({
          id,
          ...(patch.title !== undefined && { title: patch.title }),
          ...(patch.body !== undefined && { body: patch.body }),
          ...(patch.category_id !== undefined && { category_id: patch.category_id }),
          ...(patch.pinned !== undefined && { pinned: patch.pinned }),
          ...(patch.map !== undefined && { map: patch.map }),
        });
        if (!res.ok) throw new Error(res.error);
        setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, updated_at: res.data.updated_at } : n)));
      }),
    )
      .then(() => setSave("saved"))
      .catch((e: Error) => {
        setSave("error");
        setError(e.message);
      });
  }, []);

  const patchNote = useCallback(
    (id: string, patch: Partial<Note>, immediate = false) => {
      setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n)));
      pending.current.set(id, { ...pending.current.get(id), ...patch });
      setSave("saving");
      if (timer.current) clearTimeout(timer.current);
      if (immediate) flush();
      else timer.current = setTimeout(flush, 700);
    },
    [flush],
  );

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (pending.current.size > 0) {
        flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [flush]);

  function open(id: string) {
    flush();
    setActiveId(id);
    setView("write");
    setSideOpen(false);
  }

  // ── Create / delete ────────────────────────────────────────────
  function newNote(categoryId: string | null) {
    flush();
    startTransition(async () => {
      const res = await createNote(categoryId);
      if (!res.ok) return setError(res.error);
      setNotes((ns) => [res.data, ...ns]);
      if (categoryId) setCollapsed((c) => ({ ...c, [categoryId]: false }));
      setActiveId(res.data.id);
      setView("write");
      setSideOpen(false);
      requestAnimationFrame(() => document.getElementById("mu-title")?.focus());
    });
  }

  function newCategory(name: string) {
    startTransition(async () => {
      const res = await createCategory(name);
      if (!res.ok) return setError(res.error);
      setCategories((cs) => [...cs, res.data]);
    });
  }

  function rename(id: string, name: string) {
    const clean = name.trim();
    if (!clean) return;
    setCategories((cs) => cs.map((c) => (c.id === id ? { ...c, name: clean } : c)));
    startTransition(async () => {
      const res = await renameCategory(id, clean);
      if (!res.ok) setError(res.error);
    });
  }

  function confirmDelete() {
    if (!confirm) return;
    const target = confirm;
    startTransition(async () => {
      if (target.kind === "note") {
        pending.current.delete(target.id);
        const res = await deleteNote(target.id);
        if (!res.ok) return setError(res.error);
        const rest = notes.filter((n) => n.id !== target.id);
        setNotes(rest);
        if (activeId === target.id) setActiveId(rest[0]?.id ?? null);
      } else {
        const res = await deleteCategory(target.id);
        if (!res.ok) return setError(res.error);
        setCategories((cs) => cs.filter((c) => c.id !== target.id));
        setNotes((ns) => ns.map((n) => (n.category_id === target.id ? { ...n, category_id: null } : n)));
      }
      setConfirm(null);
    });
  }

  // Keyboard: Ctrl/⌘+Alt+N new note; Ctrl/⌘+S saves now; Ctrl/⌘+J toggles the assistant.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        flush();
      } else if (k === "j") {
        e.preventDefault();
        setAiOpen((o) => !o);
      } else if (k === "n" && e.altKey) {
        e.preventDefault();
        newNote(active?.category_id ?? null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── Sidebar data ───────────────────────────────────────────────
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () => (q ? notes.filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(q)) : notes),
    [notes, q],
  );
  const pinned = visible.filter((n) => n.pinned);
  const byCategory = (id: string | null) => visible.filter((n) => n.category_id === id);

  return (
    <div className={`mu${aiOpen ? " mu--ai" : ""}${sideOpen ? " mu--side" : ""}`}>
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="mu__side" aria-label="Notes">
        <div className="mu__side-head">
          <div>
            <p className="mu__label type caps">Musings</p>
            <p className="mu__today type mute">{dayFmt.format(new Date())}</p>
          </div>
          <button type="button" className="btn btn--solid mu__new" onClick={() => newNote(null)} title="New note (Ctrl+Alt+N)">
            + Note
          </button>
        </div>

        <input
          className="mu__search type"
          type="search"
          placeholder="Search notes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search notes"
        />

        <div className="mu__tree">
          {pinned.length > 0 && (
            <Group label="Pinned" count={pinned.length}>
              {pinned.map((n) => (
                <NoteLink key={n.id} note={n} active={n.id === activeId} onOpen={open} />
              ))}
            </Group>
          )}

          {categories.map((c) => {
            const list = byCategory(c.id);
            if (q && list.length === 0) return null;
            return (
              <Group
                key={c.id}
                label={c.name}
                count={list.length}
                collapsed={!q && collapsed[c.id]}
                onToggle={() => setCollapsed((s) => ({ ...s, [c.id]: !s[c.id] }))}
                onAdd={() => newNote(c.id)}
                onRename={(name) => rename(c.id, name)}
                onDelete={() => setConfirm({ kind: "category", id: c.id, name: c.name })}
              >
                {list.length === 0 ? (
                  <button type="button" className="mu__empty-cat type mute" onClick={() => newNote(c.id)}>
                    + Add the first note
                  </button>
                ) : (
                  list.map((n) => <NoteLink key={n.id} note={n} active={n.id === activeId} onOpen={open} />)
                )}
              </Group>
            );
          })}

          {(byCategory(null).length > 0 || categories.length === 0) && (
            <Group
              label="Unsorted"
              count={byCategory(null).length}
              collapsed={!q && collapsed.__unsorted}
              onToggle={() => setCollapsed((s) => ({ ...s, __unsorted: !s.__unsorted }))}
              onAdd={() => newNote(null)}
            >
              {byCategory(null).map((n) => (
                <NoteLink key={n.id} note={n} active={n.id === activeId} onOpen={open} />
              ))}
              {byCategory(null).length === 0 && <p className="mu__empty-cat type mute">No notes yet.</p>}
            </Group>
          )}

          {q && visible.length === 0 && <p className="mu__empty-cat type mute">Nothing matches “{query}”.</p>}
        </div>

        <NewCategory onCreate={newCategory} />
      </aside>

      {/* ── Canvas ──────────────────────────────────────────── */}
      <section className="mu__canvas" aria-label="Note">
        <div className="mu__bar type">
          <button type="button" className="mu__tool mu__side-toggle caps" onClick={() => setSideOpen((o) => !o)}>
            Notes
          </button>
          {active && (
            <>
              <div className="mu__seg" role="tablist" aria-label="View">
                {(["write", "read", "map"] as const).map((v) => (
                  <button key={v} type="button" role="tab" aria-selected={view === v} className="mu__seg-btn caps" onClick={() => setView(v)}>
                    {v === "write" ? "Write" : v === "read" ? "Read" : "Map"}
                  </button>
                ))}
              </div>
              <label className="mu__move">
                <span className="sr-only">Category</span>
                <select
                  className="mu__select type"
                  value={active.category_id ?? ""}
                  onChange={(e) => patchNote(active.id, { category_id: e.target.value || null }, true)}
                >
                  <option value="">Unsorted</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="mu__tool caps"
                aria-pressed={active.pinned}
                onClick={() => patchNote(active.id, { pinned: !active.pinned }, true)}
              >
                {active.pinned ? "Unpin" : "Pin"}
              </button>
              <span className={`mu__save mute${save === "error" ? " mu__save--error" : ""}`} role="status" aria-live="polite">
                {save === "saving" ? "Saving…" : save === "saved" ? "Saved" : save === "error" ? "Not saved" : ""}
              </span>
            </>
          )}
          <span className="mu__spacer" />
          {active && (
            <button
              type="button"
              className="mu__tool caps"
              onClick={() => setConfirm({ kind: "note", id: active.id, name: active.title || "this note" })}
            >
              Delete
            </button>
          )}
          <button type="button" className={`btn${aiOpen ? " btn--solid" : ""} mu__ai-toggle`} onClick={() => setAiOpen((o) => !o)} title="Assistant (Ctrl+J)">
            Assistant
          </button>
        </div>

        {error && (
          <p className="mu__error type" role="alert">
            {error}{" "}
            <button type="button" className="mu__tool caps" onClick={() => setError("")}>
              Dismiss
            </button>
          </p>
        )}

        {active ? (
          <NoteCanvas
            key={active.id}
            note={active}
            category={categoryName(active.category_id)}
            view={view}
            onChange={(patch, immediate) => patchNote(active.id, patch, immediate)}
            onView={setView}
            onRemap={() => setAiOpen(true)}
          />
        ) : (
          <div className="mu__blank">
            <p className="mu__blank-title">A clear page.</p>
            <p className="mute">Write down an idea, a brainstorm or what came out of today&apos;s session.</p>
            <button type="button" className="btn btn--solid" onClick={() => newNote(null)}>
              Start a note
            </button>
          </div>
        )}
      </section>

      {/* ── Assistant ───────────────────────────────────────── */}
      {aiOpen && (
        <Assistant
          key={active?.id ?? "none"}
          note={active}
          category={active ? categoryName(active.category_id) : undefined}
          ready={aiReady}
          onClose={() => setAiOpen(false)}
          onInsert={(text, mode) => {
            if (!active) return;
            const body = mode === "replace" ? text : `${active.body.trimEnd()}${active.body.trim() ? "\n\n" : ""}${text}\n`;
            patchNote(active.id, { body }, true);
            setView("write");
          }}
          onMap={(map) => {
            if (!active) return;
            patchNote(active.id, { map }, true);
            setView("map");
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.kind === "note" ? `Delete “${confirm.name}”?` : `Delete the “${confirm.name}” category?`}
          body={
            confirm.kind === "note"
              ? "The note and its map are gone for good. This can't be undone."
              : "Its notes are kept and move to Unsorted."
          }
          confirm={confirm.kind === "note" ? "Delete note" : "Delete category"}
          cancel="Keep it"
          onConfirm={confirmDelete}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}

// ── Sidebar pieces ───────────────────────────────────────────────
function Group({
  label,
  count,
  collapsed,
  onToggle,
  onAdd,
  onRename,
  onDelete,
  children,
}: {
  label: string;
  count: number;
  collapsed?: boolean;
  onToggle?: () => void;
  onAdd?: () => void;
  onRename?: (name: string) => void;
  onDelete?: () => void;
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="mu__group">
      <div className="mu__group-head">
        {editing && onRename ? (
          <input
            className="mu__rename type"
            defaultValue={label}
            autoFocus
            maxLength={80}
            aria-label="Category name"
            onBlur={(e) => {
              onRename(e.target.value);
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setEditing(false);
            }}
          />
        ) : (
          <button
            type="button"
            className="mu__group-toggle type"
            aria-expanded={!collapsed}
            onClick={onToggle}
            onDoubleClick={() => onRename && setEditing(true)}
            title={onRename ? "Double-click to rename" : undefined}
          >
            <span className="mu__caret" aria-hidden="true">
              {collapsed ? "▸" : "▾"}
            </span>
            <span className="mu__group-name">{label}</span>
            <span className="mu__count mute">{count}</span>
          </button>
        )}
        <span className="mu__group-tools">
          {onRename && !editing && (
            <button type="button" className="mu__icon" aria-label={`Rename ${label}`} title="Rename" onClick={() => setEditing(true)}>
              ✎
            </button>
          )}
          {onDelete && (
            <button type="button" className="mu__icon" aria-label={`Delete ${label}`} title="Delete category" onClick={onDelete}>
              ×
            </button>
          )}
          {onAdd && (
            <button type="button" className="mu__icon mu__icon--add" aria-label={`New note in ${label}`} title="New note here" onClick={onAdd}>
              +
            </button>
          )}
        </span>
      </div>
      {!collapsed && <div className="mu__group-body">{children}</div>}
    </div>
  );
}

function NoteLink({ note, active, onOpen }: { note: Note; active: boolean; onOpen: (id: string) => void }) {
  const preview = note.body.replace(/[#>*_`~\-[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 70);
  return (
    <button type="button" className="mu__note" aria-current={active ? "true" : undefined} onClick={() => onOpen(note.id)}>
      <span className="mu__note-title">{note.title || shortFmt.format(new Date(note.created_at))}</span>
      <span className="mu__note-meta type mute">
        {shortFmt.format(new Date(note.updated_at))}
        {preview ? ` · ${preview}` : ""}
      </span>
    </button>
  );
}

function NewCategory({ onCreate }: { onCreate: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!open) {
    return (
      <button type="button" className="mu__add-cat type caps" onClick={() => setOpen(true)}>
        + New category
      </button>
    );
  }
  return (
    <form
      className="mu__add-cat-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onCreate(name);
        setName("");
        setOpen(false);
      }}
    >
      <input
        className="mu__search type"
        autoFocus
        maxLength={80}
        placeholder="Category name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        aria-label="New category name"
      />
      <button type="submit" className="btn">
        Add
      </button>
    </form>
  );
}

// ── The canvas ───────────────────────────────────────────────────
const TOOLS: { cmd: FormatCommand; label: string; glyph: React.ReactNode }[] = [
  { cmd: "h2", label: "Heading", glyph: "H" },
  { cmd: "bold", label: "Bold (Ctrl+B)", glyph: <b>B</b> },
  { cmd: "italic", label: "Italic (Ctrl+I)", glyph: <i>I</i> },
  { cmd: "ul", label: "List", glyph: "•" },
  { cmd: "task", label: "Checklist", glyph: "[ ]" },
  { cmd: "quote", label: "Quote", glyph: "“”" },
  { cmd: "link", label: "Link (Ctrl+K)", glyph: "Link" },
  { cmd: "divider", label: "Divider", glyph: "—" },
];

function NoteCanvas({
  note,
  category,
  view,
  onChange,
  onView,
  onRemap,
}: {
  note: Note;
  category?: string;
  view: View;
  onChange: (patch: Partial<Note>, immediate?: boolean) => void;
  onView: (v: View) => void;
  onRemap: () => void;
}) {
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const grow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useEffect(() => {
    grow(titleRef.current);
  }, [note.title]);
  useEffect(() => {
    grow(bodyRef.current);
  }, [note.body, view]);

  function apply(edit: Edit) {
    const el = bodyRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    const ok = edit.text ? document.execCommand("insertText", false, edit.text) : document.execCommand("delete");
    if (!ok) {
      el.setRangeText(edit.text, edit.from, edit.to, "end");
      onChange({ body: el.value });
    }
    requestAnimationFrame(() => el.setSelectionRange(edit.selStart, edit.selEnd));
  }
  const run = (cmd: FormatCommand) => {
    const el = bodyRef.current;
    if (el) apply(format(cmd, el.value, el.selectionStart, el.selectionEnd));
  };

  const created = new Date(note.created_at);
  const edited = new Date(note.updated_at);

  return (
    <div className="mu__page">
      <p className="mu__date type mute">
        {dayFmt.format(created)}
        {category ? ` / ${category}` : " / Musings"}
        {edited.getTime() - created.getTime() > 60_000 ? ` · edited ${shortFmt.format(edited)}, ${timeFmt.format(edited)}` : ""}
      </p>
      <textarea
        id="mu-title"
        ref={titleRef}
        className="mu__title"
        rows={1}
        maxLength={300}
        placeholder={shortFmt.format(created)}
        value={note.title}
        aria-label="Title"
        onChange={(e) => onChange({ title: e.target.value.replace(/\n/g, " ") })}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            bodyRef.current?.focus();
          }
        }}
      />

      {view === "write" && (
        <>
          <div className="mu__tools" role="toolbar" aria-label="Formatting">
            {TOOLS.map((t) => (
              <button
                key={t.cmd}
                type="button"
                className="ed__fmt"
                title={t.label}
                aria-label={t.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => run(t.cmd)}
              >
                {t.glyph}
              </button>
            ))}
          </div>
          <textarea
            ref={bodyRef}
            className="mu__body"
            placeholder="Start typing. Ideas, feedback from a session, a brainstorm, anything."
            value={note.body}
            aria-label="Note"
            onChange={(e) => onChange({ body: e.target.value })}
            onKeyDown={(e) => {
              if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
              const k = e.key.toLowerCase();
              const cmd: FormatCommand | null = k === "b" ? "bold" : k === "i" ? "italic" : k === "k" ? "link" : null;
              if (cmd) {
                e.preventDefault();
                run(cmd);
              }
            }}
          />
        </>
      )}

      {view === "read" && (
        <div className="mu__read post--size-m post--space-normal">
          {note.body.trim() ? <Prose source={note.body} /> : <p className="mute type">Nothing written yet.</p>}
        </div>
      )}

      {view === "map" &&
        (note.map ? (
          <div className="mu__mapwrap">
            <div className="mu__map-tools type">
              <button type="button" className="mu__tool caps" onClick={onRemap}>
                Redo with the assistant
              </button>
              <button
                type="button"
                className="mu__tool caps"
                onClick={() => {
                  onChange({ body: `${note.body.trimEnd()}\n\n## Map\n\n${mapToOutline(note.map!)}\n` }, true);
                  onView("write");
                }}
              >
                Add to note as outline
              </button>
              <button type="button" className="mu__tool caps" onClick={() => onChange({ map: null }, true)}>
                Clear map
              </button>
            </div>
            <div className="mu__map" role="img" aria-label={`Mind map: ${mapToOutline(note.map).replace(/\*\*/g, "")}`}>
              <MindNode node={note.map} depth={0} />
            </div>
          </div>
        ) : (
          <div className="mu__blank mu__blank--inline">
            <p className="mu__blank-title">No map yet.</p>
            <p className="mute">Open the assistant and choose “Map it” to turn this note into a mind map.</p>
            <button type="button" className="btn" onClick={onRemap}>
              Open the assistant
            </button>
          </div>
        ))}
    </div>
  );
}

function MindNode({ node, depth }: { node: MapNode; depth: number }) {
  const kids = node.children ?? [];
  return (
    <div className={`mm mm--d${Math.min(depth, 3)}`}>
      <span className="mm__label">{node.label}</span>
      {kids.length > 0 && (
        <div className="mm__kids">
          {kids.map((k, i) => (
            <div key={i} className="mm__branch">
              <MindNode node={k} depth={depth + 1} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function mapToOutline(node: MapNode, depth = 0): string {
  const line = depth === 0 ? `**${node.label}**` : `${"  ".repeat(depth - 1)}- ${node.label}`;
  return [line, ...(node.children ?? []).map((c) => mapToOutline(c, depth + 1))].join("\n");
}

// ── The assistant ────────────────────────────────────────────────
function Assistant({
  note,
  category,
  ready,
  onClose,
  onInsert,
  onMap,
}: {
  note: Note | null;
  category?: string;
  ready: boolean;
  onClose: () => void;
  onInsert: (text: string, mode: "append" | "replace") => void;
  onMap: (map: MapNode) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState<AiAction | null>(null);
  const [question, setQuestion] = useState("");
  const [err, setErr] = useState("");
  const seq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, busy]);

  async function ask(action: AiAction, text?: string) {
    if (!note || busy) return;
    setErr("");
    setBusy(action);
    const history = turns.filter((t) => t.action === "chat").map(({ role, content }) => ({ role, content }));
    if (action === "chat") setTurns((t) => [...t, { id: ++seq.current, role: "user", content: text ?? "", action }]);
    else setTurns((t) => [...t, { id: ++seq.current, role: "user", content: AI_ACTIONS[action].label, action }]);
    try {
      const res = await fetch("/api/musings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          noteId: note.id,
          title: note.title,
          body: note.body,
          category,
          question: text,
          history: action === "chat" ? history.slice(-12) : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { text?: string; map?: MapNode; error?: string };
      if (!res.ok) throw new Error(json.error ?? "The assistant didn't answer.");
      if (json.map) {
        onMap(json.map);
        setTurns((t) => [...t, { id: ++seq.current, role: "assistant", content: "Mapped. It's on the Map tab.", action }]);
      } else {
        setTurns((t) => [...t, { id: ++seq.current, role: "assistant", content: json.text ?? "", action }]);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <aside className="mu__ai" aria-label="Assistant">
      <div className="mu__ai-head">
        <p className="mu__label type caps">Assistant</p>
        <button type="button" className="mu__icon" aria-label="Close the assistant" onClick={onClose}>
          ×
        </button>
      </div>

      {!ready ? (
        <p className="s-alert type">Add OPENAI_API_KEY to .env.local and restart the server.</p>
      ) : !note ? (
        <p className="mute type mu__ai-hint">Open a note and the assistant will work with it.</p>
      ) : (
        <>
          <div className="mu__ai-actions">
            {(Object.keys(AI_ACTIONS) as (keyof typeof AI_ACTIONS)[]).map((a) => (
              <button key={a} type="button" className="mu__chip type" title={AI_ACTIONS[a].hint} disabled={Boolean(busy)} onClick={() => ask(a)}>
                {busy === a ? "Working…" : AI_ACTIONS[a].label}
              </button>
            ))}
          </div>

          <div className="mu__thread" aria-live="polite">
            {turns.length === 0 && (
              <p className="mute type mu__ai-hint">
                Ask about “{note.title || "this note"}”, or pick an action. Map it draws a mind map; Next steps turns session
                feedback into a checklist.
              </p>
            )}
            {turns.map((t) =>
              t.role === "user" ? (
                <p key={t.id} className="mu__q type">
                  {t.content}
                </p>
              ) : (
                <div key={t.id} className="mu__a">
                  <div className="post--size-s post--space-tight">
                    <Prose source={t.content} />
                  </div>
                  {t.action !== "map" && (
                    <div className="mu__a-tools type">
                      <button type="button" className="mu__tool caps" onClick={() => onInsert(t.content, "append")}>
                        Add to note
                      </button>
                      {t.action === "sharpen" && (
                        <button type="button" className="mu__tool caps" onClick={() => onInsert(t.content, "replace")}>
                          Replace note
                        </button>
                      )}
                      <button type="button" className="mu__tool caps" onClick={() => navigator.clipboard?.writeText(t.content)}>
                        Copy
                      </button>
                    </div>
                  )}
                </div>
              ),
            )}
            {busy && <p className="mu__thinking type mute">Thinking…</p>}
            {err && (
              <p className="mu__error type" role="alert">
                {err}
              </p>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="mu__ask"
            onSubmit={(e) => {
              e.preventDefault();
              const text = question.trim();
              if (!text) return;
              setQuestion("");
              ask("chat", text);
            }}
          >
            <textarea
              className="mu__ask-input"
              rows={2}
              placeholder="Ask anything about this note"
              value={question}
              maxLength={4000}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button type="submit" className="btn btn--solid" disabled={Boolean(busy) || !question.trim()}>
              Send
            </button>
          </form>
        </>
      )}
    </aside>
  );
}
