"use client";
import { useActionState } from "react";
import { signIn, type ActionResult } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(signIn, null);
  return (
    <form action={action} className="s-form">
      <label className="s-field">
        <span className="s-label type caps">Email</span>
        <input name="email" type="email" autoComplete="username" required className="s-input" />
      </label>
      <label className="s-field">
        <span className="s-label type caps">Password</span>
        <input name="password" type="password" autoComplete="current-password" required className="s-input" />
      </label>
      {state && !state.ok && (
        <p className="s-alert type" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn--solid" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
