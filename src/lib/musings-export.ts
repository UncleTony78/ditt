/**
 * Turns a Musings page into Markdown that makes sense outside the notebook:
 * toggles become a bold heading line with their content below, and links to
 * private pages keep their words but lose the address nobody else can open.
 */
export function portableMarkdown(body: string): string {
  const out: string[] = [];
  const stack: string[] = [];
  let summary: string[] | null = null;

  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    const open = /^:::(details|detailsSummary|detailsContent)\s*$/.exec(line.trim());
    if (open) {
      stack.push(open[1]);
      if (open[1] === "detailsSummary") summary = [];
      continue;
    }
    if (line.trim() === ":::" && stack.length) {
      const closed = stack.pop();
      if (closed === "detailsSummary" && summary) {
        const text = summary.join(" ").replace(/\s+/g, " ").trim();
        if (text) out.push(`**▸ ${text}**`, "");
        summary = null;
      }
      continue;
    }
    if (summary) summary.push(line);
    else out.push(line);
  }

  return out
    .join("\n")
    .replace(/\[([^\]]*)\]\(\/studio\/musings\?note=[0-9a-f-]{36}\)/gi, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function fileName(title: string, ext: string) {
  const base =
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "untitled";
  return `${base}.${ext}`;
}
