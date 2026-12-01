import Link from "next/link";
import { Nav } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isConfigured } from "@/lib/env";
import "./site.css";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip type" href="#main">
        Skip to content
      </a>
      <header className="masthead page type">
        <Link href="/" className="nameplate" aria-label="DITT, home">
          DITT
        </Link>
        <span className="masthead__by mute">by anthony.</span>
        <Nav />
        <ThemeToggle className="theme-toggle" />
      </header>

      {!isConfigured && (
        <p className="notice page type" role="note">
          Showing sample posts. Add your Supabase keys to <code>.env.local</code> to show your own writing.
        </p>
      )}

      <main id="main" className="page">
        {children}
      </main>

      <footer className="colophon page type mute">
        <span>DITT</span>
        <span>© {new Date().getFullYear()} anthony.</span>
      </footer>
    </>
  );
}
