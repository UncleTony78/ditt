"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type MenuItem = {
  id: string;
  title: string;
  hint?: string;
  glyph?: string;
  /** Shown above the item when it starts a new group. */
  group?: string;
};

export type ListHandle = { onKeyDown: (event: KeyboardEvent) => boolean };

type Props = { items: MenuItem[]; command: (item: MenuItem) => void; empty?: string };

/** The popup list used by the "/" menu and the "[[" page picker. Arrow keys, Enter, Tab. */
export const SuggestionList = forwardRef<ListHandle, Props>(function SuggestionList({ items, command, empty }, ref) {
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const [lastItems, setLastItems] = useState(items);

  // Reset the highlight when the list changes (set during render, React's recommended pattern).
  if (items !== lastItems) {
    setLastItems(items);
    setSelected(0);
  }

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (items.length === 0) return false;
      if (event.key === "ArrowDown") {
        setSelected((s) => (s + 1) % items.length);
        return true;
      }
      if (event.key === "ArrowUp") {
        setSelected((s) => (s + items.length - 1) % items.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const item = items[selected];
        if (item) command(item);
        return true;
      }
      return false;
    },
  }));

  return (
    <div className="sg" ref={listRef} role="listbox">
      {items.length === 0 ? (
        <p className="sg__empty">{empty ?? "No matches"}</p>
      ) : (
        items.map((item, i) => (
          <div key={item.id}>
            {item.group && (i === 0 || items[i - 1].group !== item.group) && <p className="sg__group">{item.group}</p>}
            <button
              type="button"
              data-index={i}
              role="option"
              aria-selected={i === selected}
              className="sg__item"
              onMouseEnter={() => setSelected(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => command(item)}
            >
              {item.glyph !== undefined && <span className="sg__glyph">{item.glyph}</span>}
              <span className="sg__text">
                <span className="sg__title">{item.title}</span>
                {item.hint && <span className="sg__hint">{item.hint}</span>}
              </span>
            </button>
          </div>
        ))
      )}
    </div>
  );
});
