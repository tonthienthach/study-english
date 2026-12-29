"use client";

import { listAssessments } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { ScoreView } from "./ScoreView";

export function HistoryClient() {
  const { data, error } = useLoad(listAssessments);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-zinc-500">Đang tải…</p>;
  if (data.length === 0) return <p className="text-zinc-500">Bạn chưa chấm bài nào.</p>;

  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {data.map((a) => (
        <li key={a.id} className="py-3">
          <details>
            <summary className="flex cursor-pointer items-baseline justify-between gap-4">
              <span className="min-w-0 break-words">
                {a.referenceText}
                <time dateTime={a.createdAt} className="block text-xs text-zinc-500">
                  {new Date(a.createdAt).toLocaleString("vi-VN")}
                </time>
              </span>
              <strong className="text-xl">{Math.round(a.overall)}</strong>
            </summary>
            <div className="mt-4">
              <ScoreView result={a} />
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
