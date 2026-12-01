"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type State = "idle" | "recording" | "working";

const MAX_SECONDS = 15 * 60;

/** Records from the microphone, then turns the speech into text on the server. */
export function useRecorder(onText: (text: string) => void) {
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelled = useRef(false);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  const cleanup = useCallback(() => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    rec.current = null;
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  const stop = useCallback(() => {
    if (rec.current?.state === "recording") rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setError("Microphone access was blocked. Allow it in the browser's site settings.");
      return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
    chunks.current = [];
    cancelled.current = false;
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = async () => {
      const type = r.mimeType || mime || "audio/webm";
      cleanup();
      if (cancelled.current) {
        setState("idle");
        return;
      }
      setState("working");
      try {
        const form = new FormData();
        form.append("audio", new Blob(chunks.current, { type: type.split(";")[0] }));
        const res = await fetch("/api/musings/transcribe", { method: "POST", body: form });
        const json = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
        if (!res.ok || !json.text) throw new Error(json.error ?? "Couldn't transcribe that.");
        onTextRef.current(json.text);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't transcribe that.");
      } finally {
        setState("idle");
      }
    };
    rec.current = r;
    r.start(1000);
    setSeconds(0);
    setState("recording");
    tick.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS) stop();
        return s + 1;
      });
    }, 1000);
  }, [cleanup, stop]);

  const cancel = useCallback(() => {
    cancelled.current = true;
    stop();
  }, [stop]);

  return { state, seconds, error, start, stop, cancel, clearError: () => setError("") };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** A record / stop button with a running clock. */
export function MicButton({
  onText,
  label = "Speak",
  className = "",
}: {
  onText: (text: string) => void;
  label?: string;
  className?: string;
}) {
  const { state, seconds, error, start, stop, cancel, clearError } = useRecorder(onText);
  return (
    <span className={`mic ${className}`}>
      {state === "recording" ? (
        <>
          <button type="button" className="mic__btn mic__btn--on" onClick={stop} title="Stop and transcribe">
            <span className="mic__dot" aria-hidden="true" /> Stop {clock(seconds)}
          </button>
          <button type="button" className="mic__cancel" onClick={cancel} aria-label="Discard recording" title="Discard">
            ×
          </button>
        </>
      ) : (
        <button type="button" className="mic__btn" onClick={start} disabled={state === "working"} title={`${label} (uses the microphone)`}>
          {state === "working" ? "Transcribing…" : <>◉ {label}</>}
        </button>
      )}
      {error && (
        <span className="mic__error" role="alert">
          {error}{" "}
          <button type="button" className="mic__cancel" onClick={clearError} aria-label="Dismiss">
            ×
          </button>
        </span>
      )}
    </span>
  );
}

/** Plays assistant replies aloud, one at a time. */
export function useVoiceReplies() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const silence = useCallback(() => {
    audio.current?.pause();
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    setSpeaking(false);
  }, []);
  useEffect(() => () => silence(), [silence]);

  const speak = useCallback(
    async (text: string) => {
      silence();
      try {
        const res = await fetch("/api/musings/speech", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: text.slice(0, 4000) }),
        });
        if (!res.ok) return;
        url.current = URL.createObjectURL(await res.blob());
        audio.current = new Audio(url.current);
        audio.current.onended = () => setSpeaking(false);
        setSpeaking(true);
        await audio.current.play();
      } catch {
        setSpeaking(false);
      }
    },
    [silence],
  );

  return { speak, silence, speaking };
}
