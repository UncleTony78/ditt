/**
 * Writers press Enter once for a new paragraph. Markdown needs a blank line,
 * so a single line break would otherwise merge everything into one block.
 * This turns single breaks between ordinary lines into paragraph breaks,
 * leaving lists, quotes, tables, headings and code blocks alone.
 */
const STRUCTURAL = /^\s*([-*+] |\d+[.)] |>|\||#{1,6} |```|~~~|---\s*$|\*\*\*\s*$| {4}|\t)/;

export function normalizeParagraphs(source: string): string {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    out.push(line);

    const next = lines[i + 1];
    if (inFence || next === undefined) continue;
    const plain = (l: string) => l.trim() !== "" && !STRUCTURAL.test(l);
    if (plain(line) && plain(next)) out.push("");
  }
  return out.join("\n");
}
