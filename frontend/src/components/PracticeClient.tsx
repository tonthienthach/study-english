"use client";

import { useState } from "react";
import { ApiError, assessPronunciation, type Assessment } from "@/lib/api";
import { blobToBase64, MAX_RECORD_SECONDS, useRecorder } from "@/lib/use-recorder";
import { ScoreView } from "./ScoreView";

const SENTENCES = [
  "The weather is beautiful today.",
  "I would like a cup of coffee, please.",
  "She sells seashells by the seashore.",
  "Could you tell me how to get to the station?",
];

export function PracticeClient() {
  const [text, setText] = useState(SENTENCES[0]);
  const { recording, isRecording, seconds, error: micError, start, stop, clear } = useRecorder();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Assessment | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A recording and its score belong to one sentence: drop both when the sentence changes.
  function changeText(next: string) {
    if (next === text) return;
    setText(next);
    clear();
    setResult(null);
    setError(null);
  }

  function record() {
    setResult(null);
    setError(null);
    void start();
  }

  async function submit() {
    if (!recording) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const audioBase64 = await blobToBase64(recording.blob);
      setResult(
        await assessPronunciation({
          referenceText: text.trim(),
          audioBase64,
          mimeType: recording.mimeType,
        }),
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra, thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = Boolean(recording) && text.trim().length > 0 && !busy;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="ref" className="text-sm font-medium">Câu cần đọc</label>
        <textarea
          id="ref"
          rows={2}
          className="rounded border border-zinc-300 bg-transparent px-3 py-2 text-lg dark:border-zinc-700"
          value={text}
          maxLength={500}
          onChange={(e) => changeText(e.target.value)}
          disabled={isRecording || busy}
        />
        <div className="flex flex-wrap gap-2">
          {SENTENCES.map((s) => (
            <button
              key={s}
              type="button"
              className="rounded-full border border-zinc-300 px-3 py-1 text-xs dark:border-zinc-700"
              onClick={() => changeText(s)}
              disabled={isRecording || busy}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {isRecording ? (
          <button onClick={stop} className="rounded bg-red-600 px-4 py-2 font-medium text-white">
            ■ Dừng ({seconds}/{MAX_RECORD_SECONDS}s)
          </button>
        ) : (
          <button
            onClick={record}
            disabled={busy}
            className="rounded bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
          >
            ● {recording ? "Ghi lại" : "Bắt đầu ghi âm"}
          </button>
        )}
        {recording && !isRecording && (
          <>
            <audio controls src={recording.url} className="h-9" />
            <button onClick={clear} className="text-sm text-zinc-500 underline" disabled={busy}>Xoá</button>
          </>
        )}
      </div>

      <button
        onClick={submit}
        disabled={!canSubmit}
        className="self-start rounded border border-foreground px-4 py-2 font-medium disabled:opacity-40"
      >
        {busy ? "Đang chấm…" : "Chấm điểm"}
      </button>

      {(micError || error) && (
        <p role="alert" className="text-sm text-red-600">{micError ?? error}</p>
      )}
      {result && <ScoreView result={result} />}
    </div>
  );
}
