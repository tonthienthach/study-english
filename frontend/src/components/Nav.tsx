"use client";

import Link from "next/link";
import { AUTH_ENABLED } from "@/lib/config";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/use-session";

export function Nav() {
  const state = useSession();
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
        <Link href="/" className="font-semibold">Study English</Link>
        <Link href="/practice" className="text-zinc-600 hover:underline dark:text-zinc-300">Luyện phát âm</Link>
        <Link href="/history" className="text-zinc-600 hover:underline dark:text-zinc-300">Lịch sử</Link>
        <Link href="/words" className="text-zinc-600 hover:underline dark:text-zinc-300">Từ vựng</Link>
        <Link href="/review" className="text-zinc-600 hover:underline dark:text-zinc-300">Ôn từ</Link>
        {AUTH_ENABLED && state.status === "signed-in" && (
          <button
            className="ml-auto text-zinc-500 underline"
            onClick={() => getSupabase()?.auth.signOut()}
          >
            Đăng xuất
          </button>
        )}
      </nav>
    </header>
  );
}
