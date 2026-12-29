import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, listWords, reviewWord } from "./api";

const respond = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers }));
  vi.stubGlobal("fetch", fn);
  return fn;
};
const failure = async () => {
  const error = await listWords().catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
};

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("returns the parsed body", async () => {
    respond(200, [{ id: "1" }]);
    expect(await listWords()).toEqual([{ id: "1" }]);
  });

  it("asks for the page after a cursor", async () => {
    const fetchMock = respond(200, []);
    await listWords();
    await listWords("w9");
    const urls = fetchMock.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls[0]).toMatch(/\/words\?limit=50$/);
    expect(urls[1]).toMatch(/\/words\?limit=50&cursor=w9$/);
  });

  it("sends JSON to the review endpoint", async () => {
    const fetchMock = respond(200);
    await reviewWord("w1", false);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/words\/w1\/review$/);
    expect(init).toMatchObject({ method: "POST", body: '{"remembered":false}' });
  });

  it.each([
    [422, "NO_SPEECH", /Không nghe thấy giọng đọc/],
    [422, "UNDECODABLE_AUDIO", /Không đọc được bản ghi/],
    [409, "DUPLICATE_WORD", /đã có trong danh sách/],
    [429, "DAILY_QUOTA_EXCEEDED", /hết lượt chấm/],
    [503, "ASSESSMENT_UNAVAILABLE", /tạm ngưng/],
  ])("explains HTTP %i %s", async (status, code, message) => {
    respond(status, { code });
    expect(await failure()).toMatchObject({ status, message: expect.stringMatching(message) });
  });

  it("says how long to wait when rate limited", async () => {
    respond(429, {}, { "retry-after": "12" });
    expect((await failure()).message).toBe("Bạn thao tác quá nhanh, thử lại sau 12 giây.");
  });

  it.each([
    [401, /đăng nhập lại/],
    [413, /quá dài/],
    [400, /không hợp lệ/],
    [500, /Máy chủ gặp lỗi/],
  ])("explains HTTP %i without a code", async (status, message) => {
    respond(status);
    expect((await failure()).message).toMatch(message);
  });

  it("copes with an error page that is not JSON", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    expect((await failure()).status).toBe(502);
  });

  it("reports an unreachable server", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    expect(await failure()).toMatchObject({ status: 0, message: "Không kết nối được máy chủ." });
  });
});
