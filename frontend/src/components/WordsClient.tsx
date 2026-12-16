"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiError, createWord, listWords, type VocabWord } from "@/lib/api";

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Có lỗi xảy ra, thử lại sau.");

export function WordsClient() {
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const [term, setTerm] = useState("");
  const [meaning, setMeaning] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listWords().then(
      (w) => !cancelled && setWords(w),
      (e) => {
        if (cancelled) return;
        setError(message(e));
        setWords([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createWord({ term: term.trim(), meaning: meaning.trim() });
      setWords((prev) => [...(prev ?? []), created]);
      setTerm("");
      setMeaning("");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input
          required
          aria-label="Từ"
          placeholder="Từ (English)"
          className="min-w-0 flex-1 rounded border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <input
          required
          aria-label="Nghĩa"
          placeholder="Nghĩa"
          className="min-w-0 flex-1 rounded border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          value={meaning}
          onChange={(e) => setMeaning(e.target.value)}
        />
        <button
          disabled={busy || !term.trim() || !meaning.trim()}
          className="rounded bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
        >
          Thêm
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {words === null ? (
        <p className="text-zinc-500">Đang tải…</p>
      ) : words.length === 0 ? (
        <p className="text-zinc-500">Chưa có từ nào.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {words.map((w) => (
            <li key={w.id} className="flex justify-between gap-4 py-2">
              <strong>{w.term}</strong>
              <span className="text-zinc-600 dark:text-zinc-300">{w.meaning}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
