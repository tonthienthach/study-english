"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createWord, listWords, WORDS_PAGE_SIZE, type VocabWord } from "@/lib/api";
import { errorMessage as message } from "@/lib/use-load";

export function WordsClient() {
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [term, setTerm] = useState("");
  const [meaning, setMeaning] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listWords().then(
      (page) => {
        if (cancelled) return;
        setWords(page);
        setHasMore(page.length === WORDS_PAGE_SIZE);
      },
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

  async function loadMore() {
    setBusy(true);
    setError(null);
    try {
      const page = await listWords(words?.at(-1)?.id);
      setWords((prev) => [...(prev ?? []), ...page]);
      setHasMore(page.length === WORDS_PAGE_SIZE);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createWord({ term: term.trim(), meaning: meaning.trim() });
      setWords((prev) => [created, ...(prev ?? [])]);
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
          maxLength={100}
          className="min-w-0 flex-1 rounded border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <input
          required
          aria-label="Nghĩa"
          placeholder="Nghĩa"
          maxLength={500}
          className="min-w-0 flex-1 rounded border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
          value={meaning}
          onChange={(e) => setMeaning(e.target.value)}
        />
        <button
          disabled={busy || words === null || !term.trim() || !meaning.trim()}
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
      {hasMore && (
        <button
          onClick={loadMore}
          disabled={busy}
          className="self-center rounded border border-zinc-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-zinc-700"
        >
          Xem thêm
        </button>
      )}
    </div>
  );
}
