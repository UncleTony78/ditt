/**
 * Markdown formatting for the editor's textarea.
 * Each command reads the current value + selection and returns the edit to make:
 * replace [from, to) with `text`, then select [selStart, selEnd).
 */
export type Edit = { from: number; to: number; text: string; selStart: number; selEnd: number };

export type FormatCommand =
  | "h2"
  | "h3"
  | "bold"
  | "italic"
  | "strike"
  | "link"
  | "quote"
  | "ul"
  | "ol"
  | "task"
  | "code"
  | "divider";

export function format(cmd: FormatCommand, value: string, start: number, end: number): Edit {
  switch (cmd) {
    case "bold":
      return wrap(value, start, end, "**", "bold text");
    case "italic":
      return wrap(value, start, end, "*", "italic text");
    case "strike":
      return wrap(value, start, end, "~~", "struck text");
    case "h2":
      return heading(value, start, end, "## ");
    case "h3":
      return heading(value, start, end, "### ");
    case "quote":
      return prefixLines(value, start, end, () => "> ", /^> ?/);
    case "ul":
      return prefixLines(value, start, end, () => "- ", /^[-*+] (?!\[[ x]\] )/);
    case "ol":
      return prefixLines(value, start, end, (i) => `${i + 1}. `, /^\d+\. /);
    case "task":
      return prefixLines(value, start, end, () => "- [ ] ", /^[-*+] \[[ x]\] /);
    case "link":
      return link(value, start, end);
    case "code":
      return code(value, start, end);
    case "divider":
      return block(value, start, end, "---");
  }
}

/** Wrap the selection in a marker, or remove the marker if it's already there. */
function wrap(value: string, start: number, end: number, mark: string, placeholder: string): Edit {
  const m = mark.length;
  const sel = value.slice(start, end);
  // Already wrapped just outside the selection: unwrap.
  if (value.slice(start - m, start) === mark && value.slice(end, end + m) === mark) {
    return { from: start - m, to: end + m, text: sel, selStart: start - m, selEnd: end - m };
  }
  // Selection itself includes the markers: unwrap.
  if (sel.length >= m * 2 && sel.startsWith(mark) && sel.endsWith(mark)) {
    const inner = sel.slice(m, -m);
    return { from: start, to: end, text: inner, selStart: start, selEnd: start + inner.length };
  }
  // Keep surrounding spaces outside the markers ("word " → "**word** ").
  const lead = sel.match(/^\s*/)![0].length;
  const trail = sel.match(/\s*$/)![0].length;
  const core = sel.slice(lead, sel.length - trail) || placeholder;
  const text = sel.slice(0, lead) + mark + core + mark + sel.slice(sel.length - trail);
  const s = start + lead + m;
  return { from: start, to: end, text, selStart: s, selEnd: s + core.length };
}

function lineRange(value: string, start: number, end: number) {
  const from = value.lastIndexOf("\n", start - 1) + 1;
  // A selection ending at the start of a line shouldn't pull that line in.
  const effectiveEnd = end > start && value[end - 1] === "\n" ? end - 1 : end;
  let to = value.indexOf("\n", effectiveEnd);
  if (to === -1) to = value.length;
  return { from, to };
}

/** Toggle a line prefix (quote, list) on every selected line. */
function prefixLines(
  value: string,
  start: number,
  end: number,
  prefix: (i: number) => string,
  existing: RegExp,
): Edit {
  const { from, to } = lineRange(value, start, end);
  const lines = value.slice(from, to).split("\n");
  const content = lines.filter((l) => l.trim());
  const allHave = content.length > 0 && content.every((l) => existing.test(l));
  let n = 0;
  const next = lines.map((l) => {
    if (allHave) return l.replace(existing, "");
    if (!l.trim() && lines.length > 1) return l;
    // Strip any other list/quote marker first so commands swap cleanly.
    const bare = l.replace(/^(> ?|[-*+] \[[ x]\] |[-*+] |\d+\. )/, "");
    return prefix(n++) + bare;
  });
  const text = next.join("\n");
  const single = lines.length === 1;
  return {
    from,
    to,
    text,
    selStart: single ? from + text.length : from,
    selEnd: from + text.length,
  };
}

/** Toggle a heading level on the current line(s). */
function heading(value: string, start: number, end: number, mark: string): Edit {
  const { from, to } = lineRange(value, start, end);
  const lines = value.slice(from, to).split("\n");
  const allHave = lines.every((l) => l.startsWith(mark) && !l.startsWith(mark.trim() + "#"));
  const next = lines.map((l) => {
    const bare = l.replace(/^#{1,6} /, "");
    return allHave ? bare : mark + bare;
  });
  const text = next.join("\n");
  if (lines.length === 1 && !lines[0].trim()) {
    const withPh = mark + "Heading";
    return { from, to, text: withPh, selStart: from + mark.length, selEnd: from + withPh.length };
  }
  return { from, to, text, selStart: from + text.length, selEnd: from + text.length };
}

function link(value: string, start: number, end: number): Edit {
  const sel = value.slice(start, end).trim();
  if (/^https?:\/\/\S+$/.test(sel)) {
    const text = `[link text](${sel})`;
    return { from: start, to: end, text, selStart: start + 1, selEnd: start + 10 };
  }
  const label = sel || "link text";
  const text = `[${label}](https://)`;
  const urlAt = start + label.length + 3;
  return { from: start, to: end, text, selStart: urlAt, selEnd: urlAt + 8 };
}

function code(value: string, start: number, end: number): Edit {
  const sel = value.slice(start, end);
  if (sel.includes("\n") || (!sel && isEmptyLine(value, start))) {
    return block(value, start, end, "```\n" + (sel || "code") + "\n```", 4, sel ? sel.length : 4);
  }
  return wrap(value, start, end, "`", "code");
}

function isEmptyLine(value: string, pos: number) {
  const { from, to } = lineRange(value, pos, pos);
  return value.slice(from, to).trim() === "";
}

/** Insert a block on its own, separated from neighbours by blank lines. */
export function block(value: string, start: number, end: number, body: string, selOffset?: number, selLen?: number): Edit {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const pre = before.length === 0 ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const post = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const text = pre + body + post;
  const bodyAt = start + pre.length;
  const selStart = selOffset !== undefined ? bodyAt + selOffset : bodyAt + text.length - pre.length;
  const selEnd = selLen !== undefined && selOffset !== undefined ? selStart + selLen : selStart;
  return { from: start, to: end, text, selStart, selEnd };
}
