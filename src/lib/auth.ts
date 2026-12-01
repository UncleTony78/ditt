import "server-only";
import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Verifies the request comes from the site owner.
 * getUser() re-validates the JWT with Supabase (never trust getSession() on the server),
 * then is_owner() checks the owners table. The database enforces the same rule via RLS,
 * so this is defence in depth, not the only gate.
 */
export async function getOwner() {
  if (!isConfigured) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: owner, error } = await supabase.rpc("is_owner");
  if (error || owner !== true) return null;
  return { user, supabase };
}

export async function requireOwner() {
  const owner = await getOwner();
  if (!owner) redirect("/studio/login");
  return owner;
}
