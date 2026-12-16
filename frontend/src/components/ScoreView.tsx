import type { Assessment } from "@/lib/api";

const tone = (score: number) =>
  score >= 80
    ? "bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-100"
    : score >= 60
      ? "bg-yellow-100 text-yellow-900 dark:bg-yellow-900/40 dark:text-yellow-100"
      : "bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-100";

export function ScoreView({ result }: { result: Assessment }) {
  const weakest = [...result.words].sort((a, b) => a.score - b.score).slice(0, 3);
  return (
    <section aria-label="Kết quả" className="flex flex-col gap-4">
      <div className="flex items-baseline gap-3">
        <span className="text-5xl font-bold">{Math.round(result.overall)}</span>
        <span className="text-zinc-500">/ 100 điểm tổng</span>
      </div>
      <dl className="grid grid-cols-3 gap-3 text-center text-sm">
        {(
          [
            ["Chính xác", result.accuracy],
            ["Trôi chảy", result.fluency],
            ["Đầy đủ", result.completeness],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded border border-zinc-200 p-3 dark:border-zinc-800">
            <dt className="text-zinc-500">{label}</dt>
            <dd className="text-xl font-semibold">{Math.round(value)}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="mb-2 text-sm font-medium text-zinc-500">Từng từ</h3>
        <ul className="flex flex-wrap gap-2">
          {result.words.map((w, i) => (
            <li key={`${w.word}-${i}`} className={`rounded px-2 py-1 ${tone(w.score)}`}>
              {w.word} <span className="text-xs opacity-70">{Math.round(w.score)}</span>
            </li>
          ))}
        </ul>
      </div>
      {weakest.length > 0 && weakest[0].score < 80 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-zinc-500">Cần luyện thêm</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {weakest.map((w, i) => (
              <li key={`${w.word}-${i}`}>
                <strong>{w.word}</strong>
                {w.phonemes.length > 0 && (
                  <span className="text-zinc-500">
                    {" — "}
                    {w.phonemes.map((p) => `${p.phoneme} ${Math.round(p.score)}`).join(", ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
