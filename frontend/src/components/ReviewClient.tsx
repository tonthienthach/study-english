"use client";

import { useState } from "react";
import { listDueWords, reviewWord } from "@/lib/api";
import { errorMessage, useLoad } from "@/lib/use-load";

/** One flashcard at a time: recall the meaning, reveal it, then say whether you knew it. */
export function ReviewClient() {
  const { data: words, error: loadError } = useLoad(listDueWords);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loadError) return <p role="alert" className="text-sm text-red-600">{loadError}</p>;
  if (!words) return <p className="text-zinc-500">Đang tải…</p>;
  if (words.length === 0) return <p className="text-zinc-500">Hôm nay không có từ nào cần ôn.</p>;
  if (index >= words.length) return <p>Xong! Bạn đã ôn {words.length} từ.</p>;

  const word = words[index];

  async function answer(remembered: boolean) {
    setBusy(true);
    setError(null);
    try {
      await reviewWord(word.id, remembered);
      setIndex((i) => i + 1);
      setRevealed(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-500">
        Từ {index + 1}/{words.length}
      </p>
      <div className="rounded border border-zinc-200 p-6 text-center dark:border-zinc-800">
        <p className="break-words text-3xl font-semibold">{word.term}</p>
        {revealed && <p className="mt-3 break-words text-lg">{word.meaning}</p>}
      </div>
      {revealed ? (
        <div className="flex gap-3">
          <button
            onClick={() => answer(false)}
            disabled={busy}
            className="flex-1 rounded border border-zinc-300 px-4 py-2 font-medium disabled:opacity-50 dark:border-zinc-700"
          >
            Quên
          </button>
          <button
            onClick={() => answer(true)}
            disabled={busy}
            className="flex-1 rounded bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
          >
            Nhớ
          </button>
        </div>
      ) : (
        <button
          onClick={() => setRevealed(true)}
          className="rounded bg-foreground px-4 py-2 font-medium text-background"
        >
          Hiện nghĩa
        </button>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
