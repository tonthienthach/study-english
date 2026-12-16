// NEXT_PUBLIC_* must be referenced literally so Next inlines them at build time.
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// The anon / publishable key is public by design; row access is enforced server-side.
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Without Supabase settings the app runs in dev mode: no login, no token (matches an unconfigured backend). */
export const AUTH_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
