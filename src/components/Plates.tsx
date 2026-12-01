"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { pad } from "@/lib/format";

export type Plate = {
  id: string;
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
  no: number;
  date: string;
};

export function Plates({ plates }: { plates: Plate[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<number | null>(null);

  const show = useCallback((i: number) => {
    setOpen(i);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const step = useCallback(
    (d: number) => setOpen((i) => (i === null ? i : (i + d + plates.length) % plates.length)),
    [plates.length],
  );

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    const onClose = () => setOpen(null);
    el.addEventListener("keydown", onKey);
    el.addEventListener("close", onClose);
    return () => {
      el.removeEventListener("keydown", onKey);
      el.removeEventListener("close", onClose);
    };
  }, [step]);

  const current = open === null ? null : plates[open];

  return (
    <>
      <ul className="plates">
        {plates.map((p, i) => (
          <li key={p.id} className="plate">
            <button type="button" className="plate__button" onClick={() => show(i)} aria-label={`Open plate ${p.no}${p.alt ? `: ${p.alt}` : ""}`}>
              <span className="plate__frame">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={p.alt} loading={i < 6 ? "eager" : "lazy"} width={p.width ?? undefined} height={p.height ?? undefined} />
              </span>
              <span className="plate__meta type">
                <span>Pl. {pad(p.no)}</span>
                <span className="mute">{p.date}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog ref={dialog} className="viewer" aria-label="Image viewer" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        {current && (
          <div className="viewer__inner">
            <div className="viewer__bar type">
              <span>Pl. {pad(current.no)}</span>
              <span className="mute">{current.date}</span>
              <span className="viewer__spacer" />
              <button type="button" className="btn btn--quiet" onClick={() => step(-1)} aria-label="Previous image">
                Prev
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => step(1)} aria-label="Next image">
                Next
              </button>
              <button type="button" className="btn" onClick={() => dialog.current?.close()} autoFocus>
                Close
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="viewer__img" src={current.src} alt={current.alt} />
            {current.alt && <p className="viewer__alt type mute">{current.alt}</p>}
          </div>
        )}
      </dialog>
    </>
  );
}
