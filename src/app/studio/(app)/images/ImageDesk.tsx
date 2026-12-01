"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { publicImageUrl } from "@/lib/env";
import { shortDate } from "@/lib/format";
import {
  IMAGE_MODELS,
  IMAGE_PROVIDERS,
  IMAGE_SIZES,
  type ImageModelId,
  type ImageProvider,
  type ImageSizeId,
} from "@/lib/models";
import type { ImageRow } from "@/lib/types";
import { deleteImage, updateImage, uploadImage } from "../../actions";
import { ConfirmDialog } from "../Editor";

type Ready = Record<ImageProvider, boolean>;

export function ImageDesk({ images, ready }: { images: ImageRow[]; ready: Ready }) {
  const [filter, setFilter] = useState<"all" | "gallery">("all");
  const shown = filter === "all" ? images : images.filter((i) => i.in_gallery);

  return (
    <div className="desk">
      <div className="desk__tools">
        <Generator ready={ready} />
        <Uploader />
      </div>

      <section aria-labelledby="library-h" className="desk__library">
        <div className="desk__library-head">
          <h2 id="library-h" className="s-subtitle">
            Library
          </h2>
          <div className="s-tabs type" role="group" aria-label="Filter images">
            <button type="button" className="s-tab caps" aria-current={filter === "all" ? "true" : undefined} onClick={() => setFilter("all")}>
              All <span className="s-tab__n">{images.length}</span>
            </button>
            <button type="button" className="s-tab caps" aria-current={filter === "gallery" ? "true" : undefined} onClick={() => setFilter("gallery")}>
              On the Images page <span className="s-tab__n">{images.filter((i) => i.in_gallery).length}</span>
            </button>
          </div>
        </div>
        {shown.length === 0 ? (
          <div className="s-empty">
            <p className="s-empty__title">{images.length === 0 ? "No images yet." : "None on the Images page."}</p>
            <p className="mute">
              {images.length === 0
                ? "Generate one with a prompt or upload a file above."
                : "Tick “Show on Images page” on any image to hang it there."}
            </p>
          </div>
        ) : (
          <ul className="lib">
            {shown.map((img) => (
              <LibraryItem key={img.id} img={img} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Generator({ ready }: { ready: Ready }) {
  const router = useRouter();
  const anyReady = ready.openai || ready.hf;
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState<ImageModelId>(() => (IMAGE_MODELS.find((m) => ready[m.provider]) ?? IMAGE_MODELS[0]).id);
  const provider = IMAGE_PROVIDERS[IMAGE_MODELS.find((m) => m.id === model)!.provider];
  const [size, setSize] = useState<ImageSizeId>("landscape");
  const [mono, setMono] = useState(true);
  const [gallery, setGallery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<string | null>(null);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt, model, size, mono, in_gallery: gallery }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; path?: string };
      if (!res.ok || !json.path) {
        setError(json.error ?? "Generation failed. Try again.");
        return;
      }
      setLast(json.path);
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={generate} aria-labelledby="gen-h">
      <div className="panel__head">
        <h2 id="gen-h" className="s-subtitle">
          Generate
        </h2>
        <span className="type mute">{provider.label}</span>
      </div>

      {!anyReady && (
        <p className="s-alert type" role="note">
          Add <code>OPENAI_API_KEY</code> or <code>HF_TOKEN</code> to <code>.env.local</code> and restart the server to turn this on.
        </p>
      )}

      <label className="s-field">
        <span className="s-label type caps">Prompt</span>
        <textarea
          className="s-input s-input--area"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="An empty train platform at dawn, fog under the lamps"
          rows={3}
          maxLength={1000}
          required
          minLength={3}
        />
      </label>

      <div className="panel__row">
        <label className="s-field">
          <span className="s-label type caps">Model</span>
          <select className="s-input" value={model} onChange={(e) => setModel(e.target.value as ImageModelId)}>
            {(Object.keys(IMAGE_PROVIDERS) as ImageProvider[]).map((p) => (
              <optgroup
                key={p}
                label={ready[p] ? IMAGE_PROVIDERS[p].label : `${IMAGE_PROVIDERS[p].label} (add ${IMAGE_PROVIDERS[p].env})`}
              >
                {IMAGE_MODELS.filter((m) => m.provider === p).map((m) => (
                  <option key={m.id} value={m.id} disabled={!ready[p]}>
                    {m.label} — {m.note}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="s-field">
          <span className="s-label type caps">Shape</span>
          <select className="s-input" value={size} onChange={(e) => setSize(e.target.value as ImageSizeId)}>
            {IMAGE_SIZES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="panel__checks type">
        <label className="s-check">
          <input type="checkbox" checked={mono} onChange={(e) => setMono(e.target.checked)} />
          <span>Black and white</span>
        </label>
        <label className="s-check">
          <input type="checkbox" checked={gallery} onChange={(e) => setGallery(e.target.checked)} />
          <span>Show on Images page</span>
        </label>
      </div>

      {error && (
        <p className="s-alert type" role="alert">
          {error}
        </p>
      )}

      <div className="panel__foot">
        <button type="submit" className="btn btn--solid" disabled={busy || !anyReady || prompt.trim().length < 3}>
          {busy ? "Generating…" : "Generate image"}
        </button>
        {busy && <span className="type mute">Usually 5–30 seconds</span>}
      </div>

      {last && !busy && (
        <figure className="panel__result">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={publicImageUrl(last)} alt="Latest generated image" />
          <figcaption className="type mute">Saved to the library below.</figcaption>
        </figure>
      )}
    </form>
  );
}

function Uploader() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const dims = useRef<{ w: number; h: number } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setError("");
    if (preview) URL.revokeObjectURL(preview);
    if (!f) return setPreview(null);
    if (f.size > 10 * 1024 * 1024) {
      setError("That file is over 10 MB. Choose a smaller image.");
      e.target.value = "";
      return setPreview(null);
    }
    const url = URL.createObjectURL(f);
    setPreview(url);
    const img = new Image();
    img.onload = () => (dims.current = { w: img.naturalWidth, h: img.naturalHeight });
    img.src = url;
  }

  function submit(form: FormData) {
    if (dims.current) {
      form.set("width", String(dims.current.w));
      form.set("height", String(dims.current.h));
    }
    start(async () => {
      const res = await uploadImage(form);
      if (!res.ok) return setError(res.error);
      formRef.current?.reset();
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      router.refresh();
    });
  }

  return (
    <form ref={formRef} className="panel" action={submit} aria-labelledby="up-h">
      <div className="panel__head">
        <h2 id="up-h" className="s-subtitle">
          Upload
        </h2>
        <span className="type mute">JPEG, PNG, WebP, AVIF · 10 MB</span>
      </div>

      <label className="drop">
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={onFile} required />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected file preview" />
        ) : (
          <span className="type caps">Choose a file</span>
        )}
      </label>

      <label className="s-field">
        <span className="s-label type caps">Description</span>
        <input name="alt" className="s-input" maxLength={500} placeholder="What's in the picture, for screen readers" required />
      </label>

      <label className="s-check type">
        <input type="checkbox" name="in_gallery" />
        <span>Show on Images page</span>
      </label>

      {error && (
        <p className="s-alert type" role="alert">
          {error}
        </p>
      )}

      <div className="panel__foot">
        <button type="submit" className="btn btn--solid" disabled={pending}>
          {pending ? "Uploading…" : "Upload image"}
        </button>
      </div>
    </form>
  );
}

function LibraryItem({ img }: { img: ImageRow }) {
  const router = useRouter();
  const [alt, setAlt] = useState(img.alt);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  const patch = (p: { alt?: string; in_gallery?: boolean }) =>
    start(async () => {
      const res = await updateImage({ id: img.id, ...p });
      if (!res.ok) setError(res.error);
      else {
        setError("");
        router.refresh();
      }
    });

  return (
    <li className="lib__item" aria-busy={pending}>
      <div className="lib__frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={publicImageUrl(img.path)} alt={img.alt} loading="lazy" />
      </div>
      <div className="lib__meta type">
        <span className="caps">{img.source === "generated" ? "Generated" : "Uploaded"}</span>
        <span className="mute">{shortDate(img.created_at)}</span>
      </div>
      {img.model && <p className="lib__model type mute">{img.model}</p>}
      <label className="sr-only" htmlFor={`alt-${img.id}`}>
        Description
      </label>
      <input
        id={`alt-${img.id}`}
        className="s-input s-input--small"
        value={alt}
        maxLength={500}
        placeholder="Add a description"
        onChange={(e) => setAlt(e.target.value)}
        onBlur={() => alt !== img.alt && patch({ alt })}
      />
      <div className="lib__actions type">
        <label className="s-check">
          <input type="checkbox" checked={img.in_gallery} onChange={(e) => patch({ in_gallery: e.target.checked })} disabled={pending} />
          <span>Show on Images page</span>
        </label>
        <button type="button" className="ed__tool caps" onClick={() => setConfirm(true)}>
          Delete
        </button>
      </div>
      {error && (
        <p className="s-alert type" role="alert">
          {error}
        </p>
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete this image?"
          body="It's removed from the library, the Images page and any post using it as a cover. Images placed inside post text will break. This can't be undone."
          confirm="Delete image"
          cancel="Keep image"
          pending={pending}
          onCancel={() => setConfirm(false)}
          onConfirm={() =>
            start(async () => {
              const res = await deleteImage(img.id);
              if (!res.ok) setError(res.error);
              setConfirm(false);
              router.refresh();
            })
          }
        />
      )}
    </li>
  );
}
