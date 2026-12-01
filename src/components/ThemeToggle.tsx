"use client";
import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";
const EVENT = "ditt-theme";

function read(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === "dark" || set === "light") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    mq.removeEventListener("change", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore<Theme | null>(subscribe, read, () => null);

  function flip() {
    const next: Theme = read() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("ditt-theme", next);
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <button type="button" className={className} onClick={flip} aria-label="Switch between black on white and white on black">
      <span aria-hidden="true" className="theme-swatch" />
      <span className="theme-label">{theme === null ? "Theme" : theme === "dark" ? "White on black" : "Black on white"}</span>
    </button>
  );
}
