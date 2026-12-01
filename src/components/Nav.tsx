"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Writing" },
  { href: "/images", label: "Images" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Sections" className="nav">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" || path.startsWith("/p/") : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className="nav__link caps" aria-current={active ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
