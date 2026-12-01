"use client";

import { useEffect, useRef, useState } from "react";
import { Prose } from "@/components/Prose";
import { AI_ACTIONS, type AiAction, type BrainstormAction, type MapNode, type Note } from "@/lib/musings";
import { MicButton, useVoiceReplies } from "./voice";

type Mode = "brainstorm" | "tools";
export type Applied = { done: string[]; undo: { title: string; body: string } | null };

const titleOf = (n: Note) => n.title.trim() || "Untitled";

export function Assistant({
  note,
  path,
  subpages,
  ready,
  onClose,
  onInsert,
  onMap,
  onApply,
  onUndo,
}: {
  note: Note | null;
  path?: string;
  subpages: string[];
  ready: boolean;
  onClose: () => void;
  onInsert: (text: string, mode: "append" | "replace") => void;
  onMap: (map: MapNode) => void;
  onApply: (actions: BrainstormAction[]) => Promise<Applied>;
  onUndo: (snapshot: { title: string; body: string }) => void;
}) {
  const [mode, setMode] = useState<Mode>("brainstorm");
  return (
    <aside className="mu__ai" aria-label="Assistant">
      <div className="mu__ai-head">
        <div className="mu__seg" role="tablist" aria-label="Assistant mode">
          {(["brainstorm", "tools"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className="mu__seg-btn caps" onClick={() => setMode(m)}>
              {m === "brainstorm" ? "Brainstorm" : "Tools"}
            </button>
          ))}
        </div>
        <button type="button" className="mu__icon" aria-label="Close the assistant" onClick={onClose}>
          ×
        </button>
      </div>

      {!ready ? (
        <p className="s-alert type">Add OPENAI_API_KEY to .env.local and restart the server.</p>
      ) : !note ? (
        <p className="mute type mu__ai-hint">Open a page and the assistant will work with it.</p>
      ) : mode === "brainstorm" ? (
        <Brainstorm note={note} path={path} subpages={subpages} onApply={onApply} onUndo={onUndo} />
      ) : (
        <Tools note={note} path={path} onInsert={onInsert} onMap={onMap} />
      )}
    </aside>
  );
}

// ── Brainstorm: a conversation that builds the page ───────────────
type Turn = { id: number; role: "user" | "assistant"; content: string; done?: string[]; undo?: { title: string; body: string } | null };

const STARTERS = [
  "Help me plan a project. Ask me what you need to know.",
  "I just finished a session. Help me capture the feedback and next steps.",
  "I have a story idea. Ask me questions to shape it.",
];

const storeKey = (id: string) => `ditt-brainstorm:${id}`;

function Brainstorm({
  note,
  path,
  subpages,
  onApply,
  onUndo,
}: {
  note: Note;
  path?: string;
  subpages: string[];
  onApply: (actions: BrainstormAction[]) => Promise<Applied>;
  onUndo: (snapshot: { title: string; body: string }) => void;
}) {
  // The conversation is kept in this browser, per page, so it survives a reload.
  const [turns, setTurns] = useState<Turn[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem(storeKey(note.id)) ?? "[]") as Turn[];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [voiceOn, setVoiceOn] = useState(() => typeof window !== "undefined" && localStorage.getItem("ditt-voice-replies") === "1");
  const { speak, silence, speaking } = useVoiceReplies();
  const endRef = useRef<HTMLDivElement>(null);
  const seq = useRef(turns.reduce((m, t) => Math.max(m, t.id), 0));

  useEffect(() => {
    try {
      localStorage.setItem(storeKey(note.id), JSON.stringify(turns.slice(-60)));
    } catch {}
  }, [turns, note.id]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, busy]);

  async function send(message: string) {
    const text = message.trim();
    if (!text || busy) return;
    setErr("");
    setBusy(true);
    silence();
    const history = turns.slice(-30).map(({ role, content }) => ({ role, content }));
    setTurns((t) => [...t, { id: ++seq.current, role: "user", content: text }]);
    setInput("");
    try {
      const res = await fetch("/api/musings/brainstorm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: note.title, body: note.body, path, subpages, history, message: text }),
      });
      const json = (await res.json().catch(() => ({}))) as { reply?: string; actions?: BrainstormAction[]; error?: string };
      if (!res.ok || !json.reply) throw new Error(json.error ?? "The assistant didn't answer.");
      const applied = json.actions?.length ? await onApply(json.actions) : { done: [], undo: null };
      setTurns((t) => [...t, { id: ++seq.current, role: "assistant", content: json.reply!, done: applied.done, undo: applied.undo }]);
      if (voiceOn) speak(json.reply);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      setInput(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mu__thread" aria-live="polite">
        {turns.length === 0 && (
          <div className="bs__start">
            <p className="bs__start-title">What are we working on?</p>
            <p className="mute type mu__ai-hint">
              Share an idea in your own words, typed or spoken. I&apos;ll ask questions, give it structure, and when you&apos;re
              ready, write it into “{titleOf(note)}”.
            </p>
            {STARTERS.map((s) => (
              <button key={s} type="button" className="bs__starter type" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t) =>
          t.role === "user" ? (
            <p key={t.id} className="mu__q type">
              {t.content}
            </p>
          ) : (
            <div key={t.id} className="mu__a">
              {t.done && t.done.length > 0 && (
                <div className="bs__done type">
                  {t.done.map((d) => (
                    <span key={d}>✓ {d}</span>
                  ))}
                  {t.undo && (
                    <button
                      type="button"
                      className="mu__tool caps"
                      onClick={() => {
                        onUndo(t.undo!);
                        setTurns((all) => all.map((x) => (x.id === t.id ? { ...x, undo: null, done: [...(x.done ?? []), "Undone"] } : x)));
                      }}
                    >
                      Undo
                    </button>
                  )}
                </div>
              )}
              <div className="post--size-s post--space-tight">
                <Prose source={t.content} />
              </div>
              <div className="mu__a-tools type">
                <button type="button" className="mu__tool caps" onClick={() => (speaking ? silence() : speak(t.content))}>
                  {speaking ? "Stop voice" : "Read aloud"}
                </button>
              </div>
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

      {turns.length > 0 && (
        <div className="bs__quick">
          <button type="button" className="mu__chip type" disabled={busy} onClick={() => send("Write the page now from everything we've discussed. Make it well structured.")}>
            Write the page
          </button>
          <button type="button" className="mu__chip type" disabled={busy} onClick={() => send("Ask me the next most useful questions.")}>
            Ask me more
          </button>
          <button
            type="button"
            className="mu__chip type"
            disabled={busy}
            onClick={() => {
              silence();
              setTurns([]);
            }}
          >
            Start over
          </button>
        </div>
      )}

      <form
        className="mu__ask"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          className="mu__ask-input"
          rows={3}
          placeholder="Share your thinking. Enter sends, Shift+Enter for a new line."
          value={input}
          maxLength={8000}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="bs__send">
          <button type="submit" className="btn btn--solid" disabled={busy || !input.trim()}>
            Send
          </button>
        </div>
        <div className="bs__voice">
          {/* Speaking sends straight away, so it feels like a conversation. */}
          <MicButton label="Speak" onText={(t) => send(input ? `${input.trim()} ${t}` : t)} />
          <label className="bs__toggle type">
            <input
              type="checkbox"
              checked={voiceOn}
              onChange={(e) => {
                setVoiceOn(e.target.checked);
                localStorage.setItem("ditt-voice-replies", e.target.checked ? "1" : "0");
                if (!e.target.checked) silence();
              }}
            />
            Reply out loud
          </label>
        </div>
      </form>
    </>
  );
}

// ── Tools: one-click actions and a quick question ─────────────────
type ToolTurn = { id: number; role: "user" | "assistant"; content: string; action?: AiAction };

function Tools({
  note,
  path,
  onInsert,
  onMap,
}: {
  note: Note;
  path?: string;
  onInsert: (text: string, mode: "append" | "replace") => void;
  onMap: (map: MapNode) => void;
}) {
  const [turns, setTurns] = useState<ToolTurn[]>([]);
  const [busy, setBusy] = useState<AiAction | null>(null);
  const [question, setQuestion] = useState("");
  const [err, setErr] = useState("");
  const seq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, busy]);

  async function ask(action: AiAction, text?: string) {
    if (busy) return;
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
            One-click help with “{titleOf(note)}”: Map it draws a mind map; Next steps turns session feedback into a checklist.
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
  );
}
