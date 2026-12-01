"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Prose } from "@/components/Prose";
import { publicImageUrl } from "@/lib/env";
import { AI_ACTIONS, pageHref, type AiAction, type MapNode, type Note } from "@/lib/musings";
import type { ImageRow } from "@/lib/types";
import { ConfirmDialog } from "../Editor";
import { ImagePicker } from "../ImagePicker";
import { createPage, deletePage, updateNote } from "./actions";
import { BlockEditor } from "./editor/BlockEditor";
import type { EditorContext } from "./editor/extensions";

type View = "page" | "map";
type Save = "idle" | "saving" | "saved" | "error";
type Turn = { id: number; role: "user" | "assistant"; content: string; action?: AiAction };
type Drop = { id: string; zone: "before" | "inside" | "after" };

/** The server calls the notebook makes. Swappable so the UI can run without a database. */
export type MusingsApi = {
  createPage: typeof createPage;
  updateNote: typeof updateNote;
  deletePage: typeof deletePage;
};
const serverApi: MusingsApi = { createPage, updateNote, deletePage };

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

const byPosition = (a: Note, b: Note) => a.position - b.position || a.created_at.localeCompare(b.created_at);
const titleOf = (n: Note) => n.title.trim() || "Untitled";

export function Musings({
  initialNotes,
  initialNoteId,
  images,
  aiReady,
  api = serverApi,
}: {
  initialNotes: Note[];
  initialNoteId: string | null;
  images: ImageRow[];
  aiReady: boolean;
  api?: MusingsApi;
}) {
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState<string | null>(
    initialNoteId && initialNotes.some((n) => n.id === initialNoteId)
      ? initialNoteId
      : ([...initialNotes].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]?.id ?? null),
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("page");
  const [aiOpen, setAiOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const [save, setSave] = useState<Save>("idle");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<null | { id: string; name: string; inside: number }>(null);
  const [rev, setRev] = useState(0);
  const [picker, setPicker] = useState<null | ((src: string, alt: string) => void)>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [, startTransition] = useTransition();

  const active = notes.find((n) => n.id === activeId) ?? null;

  // ── Tree helpers ───────────────────────────────────────────────
  const kids = useMemo(() => {
    const map = new Map<string | null, Note[]>();
    for (const n of notes) {
      const list = map.get(n.parent_id) ?? [];
      list.push(n);
      map.set(n.parent_id, list);
    }
    for (const list of map.values()) list.sort(byPosition);
    return map;
  }, [notes]);
  const childrenOf = useCallback((id: string | null) => kids.get(id) ?? [], [kids]);
  const byId = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const ancestors = useCallback(
    (id: string | null) => {
      const out: Note[] = [];
      let cur = id ? byId.get(id)?.parent_id : null;
      while (cur) {
        const n = byId.get(cur);
        if (!n || out.includes(n)) break;
        out.unshift(n);
        cur = n.parent_id;
      }
      return out;
    },
    [byId],
  );
  const descendantIds = useCallback(
    (id: string) => {
      const out = new Set<string>();
      const walk = (p: string) =>
        childrenOf(p).forEach((c) => {
          out.add(c.id);
          walk(c.id);
        });
      walk(id);
      return out;
    },
    [childrenOf],
  );
  const nextPosition = useCallback(
    (parent: string | null) => {
      const list = childrenOf(parent);
      return list.length ? list[list.length - 1].position + 1 : 1;
    },
    [childrenOf],
  );

  // Keep the URL on the open page, and its ancestors open in the sidebar.
  useEffect(() => {
    window.history.replaceState(null, "", activeId ? pageHref(activeId) : "/studio/musings");
  }, [activeId]);
  const [lastActive, setLastActive] = useState<string | null>(null);
  if (activeId !== lastActive) {
    setLastActive(activeId);
    const opened: Record<string, boolean> = {};
    ancestors(activeId).forEach((a) => {
      opened[a.id] = true;
    });
    if (Object.keys(opened).length) setExpanded((e) => ({ ...e, ...opened }));
  }

  // ── Saving: debounce, flush on switch and leave ────────────────
  const pending = useRef<Map<string, Partial<Note>>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const batch = [...pending.current.entries()];
    pending.current.clear();
    if (!batch.length) return;
    setSave("saving");
    Promise.all(
      batch.map(async ([id, patch]) => {
        const res = await api.updateNote({
          id,
          ...(patch.title !== undefined && { title: patch.title }),
          ...(patch.body !== undefined && { body: patch.body }),
          ...(patch.parent_id !== undefined && { parent_id: patch.parent_id }),
          ...(patch.position !== undefined && { position: patch.position }),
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
  }, [api]);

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
      if (pending.current.size) {
        flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [flush]);

  const open = useCallback(
    (id: string) => {
      flush();
      setActiveId(id);
      setView("page");
      setSideOpen(false);
    },
    [flush],
  );

  // ── Create, move, delete ───────────────────────────────────────
  const addPage = useCallback(
    async (parent: string | null, title = "", go = true) => {
      flush();
      const res = await api.createPage({ parent_id: parent, position: nextPosition(parent), title });
      if (!res.ok) {
        setError(res.error);
        return null;
      }
      setNotes((ns) => [...ns, res.data]);
      if (parent) setExpanded((e) => ({ ...e, [parent]: true }));
      if (go) {
        setActiveId(res.data.id);
        setView("page");
        setSideOpen(false);
        requestAnimationFrame(() => document.getElementById("mu-title")?.focus());
      }
      return res.data;
    },
    [api, flush, nextPosition],
  );

  function move(id: string, target: Drop) {
    if (id === target.id || descendantIds(id).has(target.id)) return;
    const t = byId.get(target.id);
    if (!t) return;
    let parent: string | null;
    let position: number;
    if (target.zone === "inside") {
      parent = t.id;
      position = nextPosition(t.id);
      setExpanded((e) => ({ ...e, [t.id]: true }));
    } else {
      parent = t.parent_id;
      const sibs = childrenOf(parent).filter((s) => s.id !== id);
      const i = sibs.findIndex((s) => s.id === t.id);
      const neighbour = target.zone === "before" ? sibs[i - 1] : sibs[i + 1];
      position = neighbour ? (t.position + neighbour.position) / 2 : t.position + (target.zone === "before" ? -1 : 1);
    }
    patchNote(id, { parent_id: parent, position }, true);
  }

  function confirmDelete() {
    if (!confirm) return;
    const target = confirm;
    startTransition(async () => {
      const gone = descendantIds(target.id);
      gone.add(target.id);
      gone.forEach((g) => pending.current.delete(g));
      const res = await api.deletePage(target.id);
      if (!res.ok) return setError(res.error);
      const parent = byId.get(target.id)?.parent_id ?? null;
      const rest = notes.filter((n) => !gone.has(n.id));
      setNotes(rest);
      if (activeId && gone.has(activeId)) setActiveId(parent ?? rest[0]?.id ?? null);
      setConfirm(null);
    });
  }

  // Ctrl/⌘+Alt+N new page beside this one · Ctrl/⌘+S save now · Ctrl/⌘+J assistant
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        flush();
      } else if (k === "j") {
        e.preventDefault();
        setAiOpen((o) => !o);
      } else if (k === "n" && e.altKey) {
        e.preventDefault();
        addPage(active?.parent_id ?? null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flush, addPage, active?.parent_id]);

  // ── What the editor needs (a ref, so its plugins never hold stale data) ─
  const pathLabel = useCallback((n: Note) => ["Musings", ...ancestors(n.id).map(titleOf)].join(" / "), [ancestors]);
  const ctx = useRef<EditorContext>(null as unknown as EditorContext);
  useEffect(() => {
    ctx.current = {
      pages: () => notes.map((n) => ({ id: n.id, title: titleOf(n), path: pathLabel(n) })),
      currentId: () => activeId ?? "",
      createPage: async (title, inside) => {
        const page = await addPage(inside ? activeId : (active?.parent_id ?? null), title, false);
        return page ? { id: page.id, title: titleOf(page) } : null;
      },
      openPage: (id) => (byId.has(id) ? open(id) : setError("That page no longer exists.")),
      pickImage: (insert) => setPicker(() => insert),
    };
  });

  // ── Sidebar data ───────────────────────────────────────────────
  const q = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      q
        ? notes
            .filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(q))
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        : [],
    [notes, q],
  );
  const pinned = notes.filter((n) => n.pinned);
  const backlinks = active ? notes.filter((n) => n.id !== active.id && n.body.includes(`note=${active.id}`)) : [];
  const inside = active ? childrenOf(active.id) : [];

  const renderRow = (note: Note, depth: number): React.ReactNode => {
    const children = childrenOf(note.id);
    const isOpen = expanded[note.id];
    const zone = drop?.id === note.id ? drop.zone : null;
    return (
      <div key={note.id}>
        <div
          className={`mu__row${zone ? ` mu__row--${zone}` : ""}${dragId === note.id ? " mu__row--dragging" : ""}`}
          style={{ paddingLeft: 6 + depth * 14 }}
          draggable
          onDragStart={(e) => {
            setDragId(note.id);
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", titleOf(note));
          }}
          onDragEnd={() => {
            setDragId(null);
            setDrop(null);
          }}
          onDragOver={(e) => {
            if (!dragId || dragId === note.id) return;
            e.preventDefault();
            const r = e.currentTarget.getBoundingClientRect();
            const y = (e.clientY - r.top) / r.height;
            const next: Drop["zone"] = y < 0.28 ? "before" : y > 0.72 ? "after" : "inside";
            if (drop?.id !== note.id || drop.zone !== next) setDrop({ id: note.id, zone: next });
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragId && drop) move(dragId, drop);
            setDragId(null);
            setDrop(null);
          }}
        >
          <button
            type="button"
            className="mu__caret"
            aria-label={isOpen ? `Collapse ${titleOf(note)}` : `Expand ${titleOf(note)}`}
            aria-expanded={children.length ? Boolean(isOpen) : undefined}
            onClick={() => setExpanded((s) => ({ ...s, [note.id]: !s[note.id] }))}
            disabled={!children.length}
          >
            {children.length ? (isOpen ? "▾" : "▸") : "·"}
          </button>
          <button
            type="button"
            className="mu__row-title"
            aria-current={note.id === activeId ? "page" : undefined}
            onClick={() => open(note.id)}
          >
            {titleOf(note)}
          </button>
          <button
            type="button"
            className="mu__icon"
            aria-label={`New page inside ${titleOf(note)}`}
            title="Add a page inside"
            onClick={() => addPage(note.id)}
          >
            +
          </button>
        </div>
        {isOpen && children.map((c) => renderRow(c, depth + 1))}
      </div>
    );
  };

  return (
    <div className={`mu${aiOpen ? " mu--ai" : ""}${sideOpen ? " mu--side" : ""}`}>
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="mu__side" aria-label="Pages">
        <div className="mu__side-head">
          <div>
            <p className="mu__label type caps">Musings</p>
            <p className="mu__today type mute">{dayFmt.format(new Date())}</p>
          </div>
          <button type="button" className="btn btn--solid mu__new" onClick={() => addPage(null)} title="New page (Ctrl+Alt+N)">
            + Page
          </button>
        </div>

        <input
          className="mu__search type"
          type="search"
          placeholder="Search pages"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search pages"
        />

        <nav className="mu__tree" aria-label="Page tree">
          {q ? (
            <>
              <p className="mu__section type caps mute">Results</p>
              {results.length === 0 && <p className="mu__hint type mute">Nothing matches “{query}”.</p>}
              {results.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className="mu__result"
                  aria-current={n.id === activeId ? "page" : undefined}
                  onClick={() => open(n.id)}
                >
                  <span className="mu__row-title">{titleOf(n)}</span>
                  <span className="mu__result-path type mute">{pathLabel(n)}</span>
                </button>
              ))}
            </>
          ) : (
            <>
              {pinned.length > 0 && (
                <>
                  <p className="mu__section type caps mute">Pinned</p>
                  {pinned.map((n) => (
                    <div key={n.id} className="mu__row" style={{ paddingLeft: 6 }}>
                      <span className="mu__caret" aria-hidden="true">
                        ★
                      </span>
                      <button
                        type="button"
                        className="mu__row-title"
                        aria-current={n.id === activeId ? "page" : undefined}
                        onClick={() => open(n.id)}
                      >
                        {titleOf(n)}
                      </button>
                    </div>
                  ))}
                </>
              )}
              <p
                className={`mu__section type caps mute${dragId ? " mu__section--drop" : ""}`}
                onDragOver={(e) => {
                  if (dragId) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId) patchNote(dragId, { parent_id: null, position: nextPosition(null) }, true);
                  setDragId(null);
                  setDrop(null);
                }}
              >
                {dragId ? "Drop here for the top level" : "Pages"}
              </p>
              {childrenOf(null).length === 0 && <p className="mu__hint type mute">No pages yet.</p>}
              {childrenOf(null).map((n) => renderRow(n, 0))}
            </>
          )}
        </nav>

        <button type="button" className="mu__add-cat type caps" onClick={() => addPage(null)}>
          + New page
        </button>
      </aside>

      {/* ── Canvas ──────────────────────────────────────────── */}
      <section className="mu__canvas" aria-label="Page">
        <div className="mu__bar type">
          <button type="button" className="mu__tool mu__side-toggle caps" onClick={() => setSideOpen((o) => !o)}>
            Pages
          </button>
          {active && (
            <nav className="mu__crumbs" aria-label="Breadcrumb">
              <span className="mute">Musings</span>
              {ancestors(active.id).map((a) => (
                <span key={a.id}>
                  <span className="mute"> / </span>
                  <button type="button" className="mu__crumb" onClick={() => open(a.id)}>
                    {titleOf(a)}
                  </button>
                </span>
              ))}
              <span className="mute"> / </span>
              <span className="mu__crumb-current">{titleOf(active)}</span>
            </nav>
          )}
          <span className="mu__spacer" />
          {active && (
            <>
              <span className={`mu__save mute${save === "error" ? " mu__save--error" : ""}`} role="status" aria-live="polite">
                {save === "saving" ? "Saving…" : save === "saved" ? "Saved" : save === "error" ? "Not saved" : ""}
              </span>
              <div className="mu__seg" role="tablist" aria-label="View">
                {(["page", "map"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={view === v}
                    className="mu__seg-btn caps"
                    onClick={() => setView(v)}
                  >
                    {v === "page" ? "Page" : "Map"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="mu__tool caps"
                aria-pressed={active.pinned}
                onClick={() => patchNote(active.id, { pinned: !active.pinned }, true)}
              >
                {active.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                className="mu__tool caps"
                onClick={() => setConfirm({ id: active.id, name: titleOf(active), inside: descendantIds(active.id).size })}
              >
                Delete
              </button>
            </>
          )}
          <button
            type="button"
            className={`btn${aiOpen ? " btn--solid" : ""} mu__ai-toggle`}
            onClick={() => setAiOpen((o) => !o)}
            title="Assistant (Ctrl+J)"
          >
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
          <div className="mu__page">
            <p className="mu__date type mute">
              {dayFmt.format(new Date(active.created_at))}
              {new Date(active.updated_at).getTime() - new Date(active.created_at).getTime() > 60_000 &&
                ` · edited ${shortFmt.format(new Date(active.updated_at))}, ${timeFmt.format(new Date(active.updated_at))}`}
            </p>
            <textarea
              id="mu-title"
              key={`t:${active.id}`}
              className="mu__title"
              rows={1}
              maxLength={300}
              placeholder="Untitled"
              value={active.title}
              aria-label="Page title"
              ref={(el) => {
                if (el) {
                  el.style.height = "auto";
                  el.style.height = `${el.scrollHeight}px`;
                }
              }}
              onChange={(e) => {
                e.currentTarget.style.height = "auto";
                e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                patchNote(active.id, { title: e.target.value.replace(/\n/g, " ") });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  (document.querySelector(".mu__page .ProseMirror") as HTMLElement | null)?.focus();
                }
              }}
            />

            {inside.length > 0 && (
              <div className="mu__inside">
                {inside.map((c) => (
                  <button key={c.id} type="button" className="mu__chip-page type" onClick={() => open(c.id)}>
                    ▤ {titleOf(c)}
                  </button>
                ))}
                <button type="button" className="mu__chip-page mu__chip-page--add type" onClick={() => addPage(active.id)}>
                  + Page inside
                </button>
              </div>
            )}

            {view === "page" ? (
              <BlockEditor
                key={`${active.id}:${rev}`}
                initial={active.body}
                ctx={ctx}
                autofocus={!active.body && Boolean(active.title)}
                onChange={(md) => patchNote(active.id, { body: md })}
              />
            ) : (
              <MapView
                note={active}
                onAsk={() => setAiOpen(true)}
                onChange={(patch) => {
                  patchNote(active.id, patch, true);
                  if (patch.body !== undefined) {
                    setRev((r) => r + 1);
                    setView("page");
                  }
                }}
              />
            )}

            {backlinks.length > 0 && (
              <footer className="mu__backlinks">
                <p className="mu__section type caps mute">Linked from</p>
                <div className="mu__inside">
                  {backlinks.map((b) => (
                    <button key={b.id} type="button" className="mu__chip-page type" onClick={() => open(b.id)}>
                      ↖ {titleOf(b)}
                    </button>
                  ))}
                </div>
              </footer>
            )}
          </div>
        ) : (
          <div className="mu__blank">
            <p className="mu__blank-title">A clear page.</p>
            <p className="mute">Write down an idea, a brainstorm or what came out of today&apos;s session.</p>
            <button type="button" className="btn btn--solid" onClick={() => addPage(null)}>
              Start a page
            </button>
          </div>
        )}
      </section>

      {/* ── Assistant ───────────────────────────────────────── */}
      {aiOpen && (
        <Assistant
          key={active?.id ?? "none"}
          note={active}
          path={active ? pathLabel(active) : undefined}
          ready={aiReady}
          onClose={() => setAiOpen(false)}
          onInsert={(text, mode) => {
            if (!active) return;
            const body = mode === "replace" ? text : `${active.body.trimEnd()}${active.body.trim() ? "\n\n" : ""}${text}\n`;
            patchNote(active.id, { body }, true);
            setRev((r) => r + 1);
            setView("page");
          }}
          onMap={(map) => {
            if (!active) return;
            patchNote(active.id, { map }, true);
            setView("map");
          }}
        />
      )}

      <ImagePicker
        open={picker !== null}
        images={images}
        title="Insert an image"
        onClose={() => setPicker(null)}
        onPick={(img) => {
          picker?.(publicImageUrl(img.path), img.alt);
          setPicker(null);
        }}
      />

      {confirm && (
        <ConfirmDialog
          title={`Delete “${confirm.name}”?`}
          body={
            confirm.inside
              ? `This also deletes the ${confirm.inside} ${confirm.inside === 1 ? "page" : "pages"} inside it. This can't be undone.`
              : "The page and its map are gone for good. This can't be undone."
          }
          confirm="Delete page"
          cancel="Keep it"
          onConfirm={confirmDelete}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}

// ── Mind map ─────────────────────────────────────────────────────
function MapView({ note, onAsk, onChange }: { note: Note; onAsk: () => void; onChange: (patch: Partial<Note>) => void }) {
  if (!note.map) {
    return (
      <div className="mu__blank mu__blank--inline">
        <p className="mu__blank-title">No map yet.</p>
        <p className="mute">Open the assistant and choose “Map it” to turn this page into a mind map.</p>
        <button type="button" className="btn" onClick={onAsk}>
          Open the assistant
        </button>
      </div>
    );
  }
  const map = note.map;
  return (
    <div className="mu__mapwrap">
      <div className="mu__map-tools type">
        <button type="button" className="mu__tool caps" onClick={onAsk}>
          Redo with the assistant
        </button>
        <button
          type="button"
          className="mu__tool caps"
          onClick={() => onChange({ body: `${note.body.trimEnd()}\n\n## Map\n\n${mapToOutline(map)}\n` })}
        >
          Add to page as outline
        </button>
        <button type="button" className="mu__tool caps" onClick={() => onChange({ map: null })}>
          Clear map
        </button>
      </div>
      <div className="mu__map" role="img" aria-label={`Mind map: ${mapToOutline(map).replace(/\*\*/g, "")}`}>
        <MindNode node={map} depth={0} />
      </div>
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
  path,
  ready,
  onClose,
  onInsert,
  onMap,
}: {
  note: Note | null;
  path?: string;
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
    setTurns((t) => [
      ...t,
      { id: ++seq.current, role: "user", content: action === "chat" ? (text ?? "") : AI_ACTIONS[action].label, action },
    ]);
    try {
      const res = await fetch("/api/musings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          noteId: note.id,
          title: note.title,
          body: note.body,
          category: path?.slice(0, 80),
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
        <p className="mute type mu__ai-hint">Open a page and the assistant will work with it.</p>
      ) : (
        <>
          <div className="mu__ai-actions">
            {(Object.keys(AI_ACTIONS) as (keyof typeof AI_ACTIONS)[]).map((a) => (
              <button
                key={a}
                type="button"
                className="mu__chip type"
                title={AI_ACTIONS[a].hint}
                disabled={Boolean(busy)}
                onClick={() => ask(a)}
              >
                {busy === a ? "Working…" : AI_ACTIONS[a].label}
              </button>
            ))}
          </div>

          <div className="mu__thread" aria-live="polite">
            {turns.length === 0 && (
              <p className="mute type mu__ai-hint">
                Ask about “{titleOf(note)}”, or pick an action. Map it draws a mind map; Next steps turns session feedback
                into a checklist.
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
                        Add to page
                      </button>
                      {t.action === "sharpen" && (
                        <button type="button" className="mu__tool caps" onClick={() => onInsert(t.content, "replace")}>
                          Replace page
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
              placeholder="Ask anything about this page"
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
