import Link from "next/link";
import { Nav } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isConfigured } from "@/lib/env";
import { SOCIALS } from "@/lib/site";
import "./site.css";

const socials = SOCIALS.filter((s) => /^https:\/\//.test(s.url));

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

      <footer className="colophon page type">
        <span className="mute">DITT</span>
        {socials.length > 0 ? (
          <ul className="socials" aria-label="Elsewhere">
            {socials.map((s) => (
              <li key={s.label}>
                <a href={s.url} target="_blank" rel="noopener noreferrer me">
                  <span>{s.label}</span>
                  <span aria-hidden="true" className="mute">
                    ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <span className="colophon__end mute">© {new Date().getFullYear()} anthony.</span>
      </footer>
    </>
  );
}
