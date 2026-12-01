"use client";
import { useEffect, useRef } from "react";
import { publicImageUrl } from "@/lib/env";
import type { ImageRow } from "@/lib/types";

export function ImagePicker({
  open,
  images,
  title,
  onPick,
  onClose,
  placement,
  onPlacement,
}: {
  placement?: "full" | "left" | "right";
  onPlacement?: (p: "full" | "left" | "right") => void;
  open: boolean;
  images: ImageRow[];
  title: string;
  onPick: (img: ImageRow) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog ref={ref} className="s-dialog s-dialog--wide" onClose={onClose} aria-label={title}>
      <div className="s-dialog__bar">
        <h2 className="s-dialog__title">{title}</h2>
        {placement && onPlacement && (
          <div className="ed__seg type s-picker__place" role="radiogroup" aria-label="Place the image">
            {(
              [
                ["left", "Left of text"],
                ["full", "Full width"],
                ["right", "Right of text"],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="ed__seg-item caps">
                <input type="radio" name="placement" value={v} checked={placement === v} onChange={() => onPlacement(v)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
      {images.length === 0 ? (
        <div className="s-empty">
          <p className="s-empty__title">No images in the library.</p>
          <p className="mute">Upload or generate one on the Images page, then come back.</p>
          <a href="/studio/images" className="btn">
            Go to Images
          </a>
        </div>
      ) : (
        <ul className="s-picker">
          {images.map((img) => (
            <li key={img.id}>
              <button type="button" className="s-picker__item" onClick={() => onPick(img)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={publicImageUrl(img.path)} alt="" loading="lazy" />
                <span className="type s-picker__alt">{img.alt || "No description"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  );
}
