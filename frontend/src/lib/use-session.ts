"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { AUTH_ENABLED } from "./config";
import { getSupabase } from "./supabase";

export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; session: Session | null };

/** In dev mode (no Supabase config) the user counts as signed in with no session. */
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>(
    AUTH_ENABLED ? { status: "loading" } : { status: "signed-in", session: null },
  );

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    const apply = (session: Session | null) =>
      setState(session ? { status: "signed-in", session } : { status: "signed-out" });
    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
    return () => data.subscription.unsubscribe();
  }, []);

  return state;
}
