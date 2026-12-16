import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AUTH_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

let client: SupabaseClient | null = null;

/** Browser-side Supabase client; null when auth is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (!AUTH_ENABLED) return null;
  client ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
