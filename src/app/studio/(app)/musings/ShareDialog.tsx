"use client";

import { useEffect, useRef, useState } from "react";
import type { Note } from "@/lib/musings";
import { fileName, portableMarkdown } from "@/lib/musings-export";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const titleOf = (n: Note) => n.title.trim() || "Untitled";

/** Share a page by private link, download it as Markdown or PDF, or copy it. */
export function ShareDialog({
  note,
  inside,
  onShare,
  onUnshare,
  onClose,
}: {
  note: Note;
  /** Every page inside this one, in sidebar order, with its depth below this page (1 = direct child). */
  inside: { note: Note; depth: number }[];
  onShare: () => Promise<Result<{ token: string }>>;
  onUnshare: () => Promise<Result>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const url = note.share_token ? `${window.location.origin}/s/${note.share_token}` : "";
  const say = (text: string) => {
    setFlash(text);
    setTimeout(() => setFlash(""), 2000);
  };

  function markdown(withInside: boolean) {
    const parts = [`# ${titleOf(note)}`, portableMarkdown(note.body)];
    if (withInside) {
      for (const { note: n, depth } of inside) {
        parts.push("---", `${"#".repeat(Math.min(depth + 1, 6))} ${titleOf(n)}`, portableMarkdown(n.body));
      }
    }
    return `${parts.filter(Boolean).join("\n\n")}\n`;
  }

  function download(withInside: boolean) {
    const blob = new Blob([markdown(withInside)], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName(note.title, "md");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(done);
    } catch {
      setError("The browser didn't allow copying. Select the text and copy it yourself.");
    }
  }

  async function run(fn: () => Promise<Result<unknown>>) {
    setBusy(true);
    setError("");
    const res = await fn();
    if (!res.ok) setError(res.error);
    setBusy(false);
  }

  return (
    <dialog ref={ref} className="s-dialog sh" onClose={onClose} aria-label={`Share or export “${titleOf(note)}”`}>
      <div className="s-dialog__bar">
        <h2 className="s-dialog__title">Share or export</h2>
        <button type="button" className="btn" onClick={() => ref.current?.close()}>
          Close
        </button>
      </div>

      <div className="sh__body">
        <section className="sh__section">
          <h3 className="sh__label type caps">Link</h3>
          {url ? (
            <>
              <div className="sh__link">
                <input className="sh__url type" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" />
                <button type="button" className="btn btn--solid" onClick={() => copy(url, "Link copied")}>
                  Copy link
                </button>
              </div>
              <p className="sh__note mute">
                Anyone with this link can read this page, but not the pages inside it. Search engines won&apos;t list it.
              </p>
              <div className="sh__row">
                <a className="btn" href={url} target="_blank" rel="noreferrer">
                  Open shared page
                </a>
                <button type="button" className="btn" disabled={busy} onClick={() => run(onUnshare)}>
                  {busy ? "Working…" : "Stop sharing"}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="sh__note mute">
                Make a private link anyone can read without signing in. Only this page is shared, and you can switch the
                link off at any time.
              </p>
              <div className="sh__row">
                <button type="button" className="btn btn--solid" disabled={busy} onClick={() => run(onShare)}>
                  {busy ? "Making the link…" : "Create a share link"}
                </button>
              </div>
            </>
          )}
        </section>

        <section className="sh__section">
          <h3 className="sh__label type caps">Download</h3>
          <div className="sh__row">
            <button type="button" className="btn" onClick={() => download(false)}>
              Markdown (.md)
            </button>
            <button type="button" className="btn" onClick={() => window.open(`/studio/print/${note.id}`, "_blank", "noopener")}>
              PDF
            </button>
          </div>
          {inside.length > 0 && (
            <div className="sh__row">
              <button type="button" className="btn" onClick={() => download(true)}>
                Markdown with {inside.length} {inside.length === 1 ? "page" : "pages"} inside
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => window.open(`/studio/print/${note.id}?with=pages`, "_blank", "noopener")}
              >
                PDF with {inside.length} {inside.length === 1 ? "page" : "pages"} inside
              </button>
            </div>
          )}
          <p className="sh__note mute">PDF opens a print-ready page. Choose “Save as PDF” as the printer.</p>
        </section>

        <section className="sh__section">
          <h3 className="sh__label type caps">Copy</h3>
          <div className="sh__row">
            <button type="button" className="btn" onClick={() => copy(markdown(false), "Copied as Markdown")}>
              Copy as Markdown
            </button>
            <button type="button" className="btn" onClick={() => copy(`${titleOf(note)}\n\n${portableMarkdown(note.body)}`, "Copied as text")}>
              Copy as text
            </button>
          </div>
        </section>

        <p className="sh__status type" role="status" aria-live="polite">
          {error || flash}
        </p>
      </div>
    </dialog>
  );
}
