"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/use-session";

/** Renders children only for signed-in users; otherwise shows the sign-in form. */
export function AuthGate({ children }: { children: ReactNode }) {
  const state = useSession();
  if (state.status === "loading") return <p className="p-6 text-zinc-500">Đang tải…</p>;
  if (state.status === "signed-out") return <SignInForm />;
  return <>{children}</>;
}

function SignInForm() {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setMessage(null);
    const { data, error } =
      mode === "sign-in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) setMessage(error.message);
    else if (mode === "sign-up" && !data.session) {
      setMessage("Đã gửi email xác nhận. Hãy mở email rồi đăng nhập.");
      setMode("sign-in");
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-10 flex w-full max-w-sm flex-col gap-3 p-6">
      <h1 className="text-xl font-semibold">{mode === "sign-in" ? "Đăng nhập" : "Tạo tài khoản"}</h1>
      <input
        className="rounded border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        type="email"
        required
        autoComplete="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        className="rounded border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        type="password"
        required
        minLength={6}
        autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
        placeholder="Mật khẩu (tối thiểu 6 ký tự)"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button
        disabled={busy}
        className="rounded bg-foreground px-3 py-2 font-medium text-background disabled:opacity-50"
      >
        {busy ? "Đang xử lý…" : mode === "sign-in" ? "Đăng nhập" : "Đăng ký"}
      </button>
      {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
      <button
        type="button"
        className="text-sm text-zinc-500 underline"
        onClick={() => setMode(mode === "sign-in" ? "sign-up" : "sign-in")}
      >
        {mode === "sign-in" ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập"}
      </button>
    </form>
  );
}
