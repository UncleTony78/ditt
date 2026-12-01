"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArticleView, MorePosts } from "@/components/Prose";
import { publicImageUrl } from "@/lib/env";
import { readingMinutes, slugify } from "@/lib/format";
import { sidebarPosts } from "@/lib/links";
import { DISPLAY_DEFAULTS, type ImageRow, type PostLayout, type PostLink, type PostRow, type Sidebar } from "@/lib/types";
import { deletePost, savePost, type PostInputT } from "../actions";
import { block, format, type Edit, type FormatCommand } from "./format";
import { ImagePicker } from "./ImagePicker";

const TOOLS: { cmd: FormatCommand; label: string; glyph: React.ReactNode; keys?: string }[][] = [
  [
    { cmd: "h2", label: "Heading", glyph: "H2" },
    { cmd: "h3", label: "Subheading", glyph: "H3" },
  ],
  [
    { cmd: "bold", label: "Bold", glyph: <b>B</b>, keys: "Ctrl+B" },
    { cmd: "italic", label: "Italic", glyph: <i>I</i>, keys: "Ctrl+I" },
    { cmd: "strike", label: "Strikethrough", glyph: <s>S</s> },
    { cmd: "link", label: "Link", glyph: "Link", keys: "Ctrl+K" },
  ],
  [
    { cmd: "quote", label: "Quote", glyph: "“”" },
    { cmd: "ul", label: "Bulleted list", glyph: "• List" },
    { cmd: "ol", label: "Numbered list", glyph: "1. List" },
    { cmd: "task", label: "Checklist", glyph: "[ ]" },
  ],
  [
    { cmd: "code", label: "Code", glyph: "</>" },
    { cmd: "divider", label: "Section break", glyph: "* * *" },
  ],
];

type Draft = Omit<PostInputT, "id">;

function fromPost(post?: PostRow): Draft {
  return {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    kind: post?.kind ?? "text",
    dek: post?.dek ?? "",
    body: post?.body ?? "",
    cover_image_id: post?.cover_image_id ?? null,
    status: post?.status ?? "draft",
    layout: post?.layout ?? DISPLAY_DEFAULTS.layout,
    text_size: post?.text_size ?? DISPLAY_DEFAULTS.text_size,
    text_align: post?.text_align ?? DISPLAY_DEFAULTS.text_align,
    sidebar: post?.sidebar ?? DISPLAY_DEFAULTS.sidebar,
    spacing: post?.spacing ?? DISPLAY_DEFAULTS.spacing,
  };
}

export function Editor({ post, images, posts = [] }: { post?: PostRow; images: ImageRow[]; posts?: PostLink[] }) {
  const router = useRouter();
  const [id, setId] = useState(post?.id);
  const [draft, setDraft] = useState<Draft>(() => fromPost(post));
  const [saved, setSaved] = useState<Draft>(() => fromPost(post));
  const [slugTouched, setSlugTouched] = useState(Boolean(post?.slug));
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [picker, setPicker] = useState<null | "cover" | "inline">(null);
  const [placement, setPlacement] = useState<"full" | "left" | "right">("full");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "ok" | "error"; text: string }>({ kind: "idle", text: "" });
  const [pending, startTransition] = useTransition();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);
  const cover = images.find((i) => i.id === draft.cover_image_id) ?? null;
  const effectiveSlug = draft.slug || slugify(draft.title);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  // Grow title and body textareas with their content.
  const autosize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useEffect(() => {
    autosize(titleRef.current);
  }, [draft.title]);
  useEffect(() => {
    autosize(bodyRef.current);
  }, [draft.body, tab]);

  const save = useCallback(
    (nextStatus?: Draft["status"]) => {
      const payload: PostInputT = { ...draft, slug: effectiveSlug, status: nextStatus ?? draft.status, ...(id ? { id } : {}) };
      startTransition(async () => {
        const res = await savePost(payload);
        if (!res.ok) {
          setStatus({ kind: "error", text: res.error });
          return;
        }
        const next = { ...payload } as Draft & { id?: string };
        delete next.id;
        setDraft(next);
        setSaved(next);
        setSlugTouched(true);
        setStatus({ kind: "ok", text: `${res.message} at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
        if (!id && res.id) {
          setId(res.id);
          router.replace(`/studio/posts/${res.id}`);
        }
        router.refresh();
      });
    },
    [draft, effectiveSlug, id, router],
  );

  // Ctrl/Cmd+S saves without changing status.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (draft.title.trim()) save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, draft.title]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Apply an edit through the browser so Ctrl+Z still works, then restore the selection. */
  function applyEdit(edit: Edit) {
    const el = bodyRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    const ok = edit.text ? document.execCommand("insertText", false, edit.text) : document.execCommand("delete");
    if (!ok) {
      el.setRangeText(edit.text, edit.from, edit.to, "end");
      set("body", el.value);
    }
    requestAnimationFrame(() => {
      el.setSelectionRange(edit.selStart, edit.selEnd);
      autosize(el);
    });
  }

  function run(cmd: FormatCommand) {
    const el = bodyRef.current;
    if (!el) return;
    applyEdit(format(cmd, el.value, el.selectionStart, el.selectionEnd));
  }

  function onBodyKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    const cmd: FormatCommand | null =
      key === "b" ? "bold" : key === "i" ? "italic" : key === "k" ? "link" : key === "x" && e.shiftKey ? "strike" : null;
    if (cmd) {
      e.preventDefault();
      run(cmd);
    }
  }

  function insertImage(img: ImageRow) {
    setPicker(null);
    const el = bodyRef.current;
    const alt = img.alt.replace(/[\[\]]/g, "");
    const snippet = `![${alt}](${publicImageUrl(img.path)}${placement === "full" ? "" : ` "${placement}"`})`;
    if (!el) {
      set("body", `${draft.body}\n\n${snippet}\n`);
      return;
    }
    requestAnimationFrame(() => applyEdit(block(el.value, el.selectionStart, el.selectionEnd, snippet)));
  }

  function remove() {
    if (!id) return;
    startTransition(async () => {
      const res = await deletePost(id);
      if (!res.ok) {
        setStatus({ kind: "error", text: res.error });
        setConfirmDelete(false);
        return;
      }
      setSaved(draft); // clear dirty so the unload guard doesn't fire
      router.push("/studio");
      router.refresh();
    });
  }

  // The sidebar in Preview shows this post among the real published ones.
  const previewLinks = useMemo(() => {
    const self: PostLink = {
      id: id ?? "draft",
      slug: effectiveSlug || "draft",
      title: draft.title || "Untitled",
      kind: draft.kind,
      published_at: saved.status === "published" ? (post?.published_at ?? null) : null,
    };
    const rest = posts.filter((p) => p.id !== id);
    const merged = saved.status === "published" && post?.published_at ? [...rest, self].sort(byNewest) : [self, ...rest];
    return sidebarPosts(merged, self.id);
  }, [posts, id, draft.title, draft.kind, effectiveSlug, saved.status, post?.published_at]);

  const isPublished = saved.status === "published";
  const canSave = draft.title.trim().length > 0 && !pending;

  return (
    <main className="ed">
      <div className="ed__bar type">
        <Link href="/studio" className="caps ed__back">
          ← Posts
        </Link>
        <span className={`s-status s-status--${saved.status} caps`}>{isPublished ? "Published" : "Draft"}</span>
        <span className={`ed__status ${status.kind === "error" ? "ed__status--error" : "mute"}`} role="status" aria-live="polite">
          {pending ? "Saving…" : status.kind === "error" ? status.text : dirty ? "Unsaved changes" : status.text}
        </span>
        <span className="ed__spacer" />
        {isPublished && id && (
          <Link href={`/p/${saved.slug}`} target="_blank" className="btn btn--quiet">
            View post
          </Link>
        )}
        {isPublished ? (
          <>
            <button type="button" className="btn" disabled={!canSave} onClick={() => save("draft")}>
              Unpublish
            </button>
            <button type="button" className="btn btn--solid" disabled={!canSave || !dirty} onClick={() => save("published")}>
              Update post
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" disabled={!canSave} onClick={() => save("draft")}>
              Save draft
            </button>
            <button type="button" className="btn btn--solid" disabled={!canSave} onClick={() => save("published")}>
              Publish
            </button>
          </>
        )}
      </div>

      <div className="ed__grid">
        <div className={`ed__doc${tab === "preview" ? " ed__doc--wide" : ""}`}>
          <textarea
            ref={titleRef}
            className="ed__title"
            placeholder="Untitled"
            value={draft.title}
            rows={1}
            maxLength={300}
            aria-label="Title"
            onChange={(e) => {
              set("title", e.target.value);
              if (!slugTouched) set("slug", "");
            }}
          />
          <input
            className="ed__dek"
            placeholder="Add a line under the title (optional)"
            value={draft.dek}
            maxLength={600}
            aria-label="Standfirst"
            onChange={(e) => set("dek", e.target.value)}
          />

          {draft.kind === "image" && (
            <div className="ed__cover">
              {cover ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicImageUrl(cover.path)} alt={cover.alt} />
                  <div className="ed__cover-actions">
                    <button type="button" className="btn" onClick={() => setPicker("cover")}>
                      Change image
                    </button>
                    <button type="button" className="btn btn--quiet" onClick={() => set("cover_image_id", null)}>
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" className="ed__cover-empty type caps" onClick={() => setPicker("cover")}>
                  Choose the image for this post
                </button>
              )}
            </div>
          )}

          <div className="ed__toolbar type">
            <div className="ed__tabs" role="tablist" aria-label="Mode">
              <button type="button" role="tab" aria-selected={tab === "write"} className="ed__tab caps" onClick={() => setTab("write")}>
                Write
              </button>
              <button type="button" role="tab" aria-selected={tab === "preview"} className="ed__tab caps" onClick={() => setTab("preview")}>
                Preview
              </button>
            </div>
            {tab === "write" && (
              <div className="ed__tools" role="toolbar" aria-label="Formatting">
                {TOOLS.map((group, gi) => (
                  <div key={gi} className="ed__tool-group">
                    {group.map((t) => (
                      <button
                        key={t.cmd}
                        type="button"
                        className="ed__fmt"
                        aria-label={t.label}
                        title={t.keys ? `${t.label} (${t.keys})` : t.label}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => run(t.cmd)}
                      >
                        {t.glyph}
                      </button>
                    ))}
                  </div>
                ))}
                <div className="ed__tool-group">
                  <button
                    type="button"
                    className="ed__fmt"
                    aria-label="Insert image"
                    title="Insert image"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setPicker("inline")}
                  >
                    Image
                  </button>
                </div>
              </div>
            )}
          </div>

          {tab === "write" ? (
            <textarea
              ref={bodyRef}
              className={`ed__body ed__body--size-${draft.text_size} ed__body--space-${draft.spacing} ed__body--align-${draft.text_align}`}
              placeholder={draft.kind === "image" ? "Say something about the image (optional)" : "Start writing"}
              value={draft.body}
              aria-label="Body"
              onChange={(e) => set("body", e.target.value)}
              onKeyDown={onBodyKey}
            />
          ) : (
            <div className="ed__preview">
              <ArticleView
                title={draft.title || "Untitled"}
                dek={draft.dek}
                body={draft.body}
                cover={cover}
                kind={draft.kind}
                layout={draft.layout}
                textSize={draft.text_size}
                textAlign={draft.text_align}
                sidebar={draft.sidebar}
                spacing={draft.spacing}
                aside={<MorePosts posts={previewLinks} currentId={id ?? "draft"} />}
                meta={draft.kind === "text" && draft.body.trim() ? <>{readingMinutes(draft.body)} min read</> : null}
              />
              {!draft.body.trim() && <p className="mute type">Nothing written yet.</p>}
            </div>
          )}
        </div>

        <aside className="ed__side" aria-label="Post settings">
          <fieldset className="ed__group">
            <legend className="s-label type caps">Kind</legend>
            <div className="ed__seg type">
              {(["text", "image"] as const).map((k) => (
                <label key={k} className="ed__seg-item caps">
                  <input type="radio" name="kind" value={k} checked={draft.kind === k} onChange={() => set("kind", k)} />
                  <span>{k === "text" ? "Text" : "Image"}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="ed__group">
            <span className="s-label type caps">Address</span>
            <span className="ed__slug type">
              <span className="mute">/p/</span>
              <input
                value={draft.slug}
                placeholder={slugify(draft.title) || "post-address"}
                maxLength={120}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-"));
                }}
              />
            </span>
          </label>

          {draft.kind === "text" && (
            <div className="ed__group">
              <span className="s-label type caps">Cover image</span>
              {cover ? (
                <div className="ed__thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicImageUrl(cover.path)} alt={cover.alt} />
                  <div className="ed__thumb-actions">
                    <button type="button" className="ed__tool caps" onClick={() => setPicker("cover")}>
                      Change
                    </button>
                    <button type="button" className="ed__tool caps" onClick={() => set("cover_image_id", null)}>
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="btn" onClick={() => setPicker("cover")}>
                  Add cover image
                </button>
              )}
            </div>
          )}

          <fieldset className="ed__group">
            <legend className="s-label type caps">Layout</legend>
            <div className="ed__layouts">
              {LAYOUTS.filter((l) => !(draft.kind === "image" && l.id === "none")).map((l) => (
                <label key={l.id} className="ed__layout">
                  <input type="radio" name="layout" value={l.id} checked={draft.layout === l.id} onChange={() => set("layout", l.id)} />
                  <LayoutThumb layout={l.id} sidebar={draft.sidebar} />
                  <span className="ed__layout-name type">{l.label}</span>
                </label>
              ))}
            </div>
            {!cover && draft.layout !== "none" && (
              <span className="ed__note type mute">No cover image yet, so this shows as text only. Add one under Cover image.</span>
            )}
          </fieldset>

          <fieldset className="ed__group">
            <legend className="s-label type caps">Other posts</legend>
            <Seg
              name="sidebar"
              value={draft.sidebar}
              onChange={(v) => set("sidebar", v)}
              options={[
                ["left", "Left"],
                ["none", "Off"],
                ["right", "Right"],
              ]}
            />
            {draft.layout === "side" && draft.sidebar !== "none" && cover && (
              <span className="ed__note type mute">With Split, the list sits below the post.</span>
            )}
          </fieldset>

          <fieldset className="ed__group">
            <legend className="s-label type caps">Spacing</legend>
            <Seg
              name="spacing"
              value={draft.spacing}
              onChange={(v) => set("spacing", v)}
              options={[
                ["tight", "Tight"],
                ["normal", "Normal"],
                ["airy", "Airy"],
              ]}
            />
          </fieldset>

          <fieldset className="ed__group">
            <legend className="s-label type caps">Text size</legend>
            <Seg
              name="text_size"
              value={draft.text_size}
              onChange={(v) => set("text_size", v)}
              options={[
                ["s", "Small"],
                ["m", "Medium"],
                ["l", "Large"],
              ]}
            />
          </fieldset>

          <fieldset className="ed__group">
            <legend className="s-label type caps">Alignment</legend>
            <Seg
              name="text_align"
              value={draft.text_align}
              onChange={(v) => set("text_align", v)}
              options={[
                ["justify", "Justified"],
                ["left", "Left"],
              ]}
            />
          </fieldset>

          <div className="ed__group type mute">
            <span>{draft.body.trim() ? draft.body.trim().split(/\s+/).length : 0} words</span>
            <span>Ctrl/⌘ + S saves</span>
          </div>

          {id && (
            <div className="ed__group ed__danger">
              <button type="button" className="ed__tool caps" onClick={() => setConfirmDelete(true)}>
                Delete post
              </button>
            </div>
          )}
        </aside>
      </div>

      <ImagePicker
        open={picker !== null}
        images={images}
        title={picker === "inline" ? "Insert an image" : "Choose an image"}
        placement={picker === "inline" ? placement : undefined}
        onPlacement={setPlacement}
        onClose={() => setPicker(null)}
        onPick={(img) => {
          if (picker === "inline") insertImage(img);
          else {
            set("cover_image_id", img.id);
            setPicker(null);
          }
        }}
      />

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete "${saved.title || "Untitled"}"?`}
          body="The post comes off the site and out of the studio. This can't be undone."
          confirm="Delete post"
          cancel="Keep post"
          pending={pending}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </main>
  );
}

export function ConfirmDialog({
  title,
  body,
  confirm,
  cancel,
  pending,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="s-dialog" onClose={onCancel} aria-label={title}>
      <div className="s-dialog__body">
        <h2 className="s-dialog__title">{title}</h2>
        <p className="mute">{body}</p>
        <div className="s-dialog__actions">
          <button type="button" className="btn" onClick={onCancel} autoFocus>
            {cancel}
          </button>
          <button type="button" className="btn btn--solid" onClick={onConfirm} disabled={pending}>
            {pending ? "Deleting…" : confirm}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Seg<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="ed__seg type" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map(([v, label]) => (
        <label key={v} className="ed__seg-item caps">
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}

function byNewest(a: PostLink, b: PostLink) {
  return (b.published_at ?? "").localeCompare(a.published_at ?? "");
}

const LAYOUTS: { id: PostLayout; label: string }[] = [
  { id: "top", label: "Classic" },
  { id: "wide", label: "Wide cover" },
  { id: "side", label: "Split" },
  { id: "none", label: "Text only" },
];

/** A tiny drawing of the layout, including where the sidebar would sit. */
function LayoutThumb({ layout, sidebar }: { layout: PostLayout; sidebar: Sidebar }) {
  const aside = layout !== "side" && sidebar !== "none" ? sidebar : "none";
  const lines = (
    <span className="lt__lines">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
  return (
    <span className={`lt lt--${layout}`} aria-hidden="true">
      {layout === "wide" && <span className="lt__img lt__img--wide" />}
      <span className="lt__body">
        {aside === "left" && <span className="lt__aside" />}
        <span className="lt__main">
          {layout === "side" ? (
            <span className="lt__split">
              <span className="lt__img" />
              {lines}
            </span>
          ) : (
            <>
              <span className="lt__title" />
              {layout === "top" && <span className="lt__img" />}
              {lines}
            </>
          )}
        </span>
        {aside === "right" && <span className="lt__aside" />}
      </span>
    </span>
  );
}
