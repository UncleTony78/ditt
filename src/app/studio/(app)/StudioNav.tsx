"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function StudioNav() {
  const path = usePathname();
  const items = [
    { href: "/studio", label: "Posts", active: path === "/studio" || path.startsWith("/studio/posts") },
    { href: "/studio/images", label: "Images", active: path.startsWith("/studio/images") },
    { href: "/studio/musings", label: "Musings", active: path.startsWith("/studio/musings") },
  ];
  return (
    <nav className="s-nav type" aria-label="Studio">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className="s-nav__link caps" aria-current={i.active ? "page" : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
