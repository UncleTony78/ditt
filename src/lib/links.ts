import type { PostLink } from "@/lib/types";

/** Posts for the sidebar: the newest ten, always including the one being read. */
export function sidebarPosts(all: PostLink[], currentId?: string, limit = 10): PostLink[] {
  const list = all.slice(0, limit).map(toLink);
  if (currentId && !list.some((p) => p.id === currentId)) {
    const current = all.find((p) => p.id === currentId);
    if (current) list.push(toLink(current));
  }
  return list;
}

function toLink(p: PostLink): PostLink {
  return { id: p.id, slug: p.slug, title: p.title, kind: p.kind, published_at: p.published_at };
}
