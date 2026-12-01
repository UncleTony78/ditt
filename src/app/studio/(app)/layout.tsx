import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireOwner } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { signOut } from "../actions";
import { StudioNav } from "./StudioNav";

export default async function StudioAppLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured) {
    return (
      <main className="s-page">
        <h1 className="s-title">Connect Supabase</h1>
        <p className="s-lede">
          The studio needs a database. Add your keys to <code>.env.local</code>, run the migration, then restart the
          server. README.md has the steps.
        </p>
      </main>
    );
  }
  const { user } = await requireOwner();

  return (
    <>
      <header className="s-bar">
        <Link href="/studio" className="s-bar__plate">
          DITT <span className="type caps">Studio</span>
        </Link>
        <StudioNav />
        <div className="s-bar__end type">
          <span className="mute s-bar__user">{user.email}</span>
          <Link href="/" className="s-bar__link caps" target="_blank">
            View site
          </Link>
          <ThemeToggle className="s-bar__link caps s-theme" />
          <form action={signOut}>
            <button type="submit" className="s-bar__link caps">
              Sign out
            </button>
          </form>
        </div>
      </header>
      {children}
    </>
  );
}
