import { API_URL } from "./config";
import { getSupabase } from "./supabase";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export interface PhonemeScore {
  phoneme: string;
  score: number;
}
export interface WordScore {
  word: string;
  score: number;
  phonemes: PhonemeScore[];
}
export interface Assessment {
  id: string;
  referenceText: string;
  createdAt: string;
  overall: number;
  accuracy: number;
  fluency: number;
  completeness: number;
  words: WordScore[];
}
export interface VocabWord {
  id: string;
  term: string;
  meaning: string;
  createdAt: string;
  /** Spaced-repetition level, 0 = not remembered yet. */
  box: number;
  dueAt: string;
}

/** Messages for errors the API identifies by `code` (several share an HTTP status). */
const MESSAGES: Record<string, string> = {
  NO_SPEECH: "Không nghe thấy giọng đọc. Hãy nói to, rõ hơn và ghi lại.",
  UNDECODABLE_AUDIO: "Không đọc được bản ghi âm. Hãy ghi lại.",
  DAILY_QUOTA_EXCEEDED: "Bạn đã dùng hết lượt chấm trong 24 giờ qua. Hãy quay lại sau.",
  DUPLICATE_WORD: "Từ này với nghĩa này đã có trong danh sách.",
  ASSESSMENT_UNAVAILABLE: "Dịch vụ chấm điểm đang tạm ngưng, thử lại sau.",
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const supabase = getSupabase();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Không kết nối được máy chủ.", 0);
  }
  if (res.ok) return (await res.json()) as T;

  const retry = Number(res.headers.get("retry-after")) || undefined;
  const body: { code?: string } | null = await res.json().catch(() => null);
  const known = body?.code && MESSAGES[body.code];
  if (known) throw new ApiError(known, res.status, retry);
  if (res.status === 401) throw new ApiError("Phiên đăng nhập hết hạn, hãy đăng nhập lại.", 401);
  if (res.status === 429) {
    throw new ApiError(
      `Bạn thao tác quá nhanh${retry ? `, thử lại sau ${retry} giây` : ""}.`,
      429,
      retry,
    );
  }
  if (res.status === 413) throw new ApiError("Bản ghi âm quá dài.", 413);
  if (res.status === 400) throw new ApiError("Dữ liệu không hợp lệ.", 400);
  throw new ApiError("Máy chủ gặp lỗi, thử lại sau.", res.status);
}

export const assessPronunciation = (input: {
  referenceText: string;
  audioBase64: string;
  mimeType: string;
  locale?: string;
}) =>
  request<Assessment>("/assessments/pronunciation", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const listAssessments = () => request<Assessment[]>("/assessments");

export const WORDS_PAGE_SIZE = 50;

/** Newest first. Pass the id of the last word received to get the next page. */
export const listWords = (cursor?: string) =>
  request<VocabWord[]>(`/words?limit=${WORDS_PAGE_SIZE}${cursor ? `&cursor=${cursor}` : ""}`);

export const createWord = (input: { term: string; meaning: string }) =>
  request<VocabWord>("/words", { method: "POST", body: JSON.stringify(input) });

export const listDueWords = () => request<VocabWord[]>("/words/due");

export const reviewWord = (id: string, remembered: boolean) =>
  request<VocabWord>(`/words/${id}/review`, {
    method: "POST",
    body: JSON.stringify({ remembered }),
  });
