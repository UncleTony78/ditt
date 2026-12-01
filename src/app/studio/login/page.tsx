import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwner } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getOwner()) redirect("/studio");
  return (
    <main className="login">
      <div className="login__card">
        <p className="login__plate">DITT</p>
        <h1 className="login__title type caps">Studio</h1>
        {!isConfigured ? (
          <p className="s-alert type" role="alert">
            Supabase isn&rsquo;t connected yet. Add your keys to <code>.env.local</code> and restart the server, then sign in
            here.
          </p>
        ) : (
          <LoginForm />
        )}
      </div>
    </main>
  );
}
