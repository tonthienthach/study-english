import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, assessPronunciation } from "@/lib/api";
import { PracticeClient } from "./PracticeClient";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  assessPronunciation: vi.fn(),
}));

const result = {
  id: "1",
  referenceText: "x",
  createdAt: "2026-01-01T00:00:00Z",
  overall: 72.4,
  accuracy: 60,
  fluency: 70,
  completeness: 87,
  words: [
    { word: "weather", score: 95, phonemes: [] },
    { word: "today", score: 41, phonemes: [{ phoneme: "ey", score: 30 }] },
  ],
};

class FakeRecorder {
  static isTypeSupported = (type: string) => type === "audio/webm";
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable?: (e: { data: Blob }) => void;
  onstop?: () => void;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["sound"]) });
    this.onstop?.();
  }
}

const track = { stop: vi.fn() };
const getUserMedia = vi.fn();

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  getUserMedia.mockResolvedValue({ getTracks: () => [track] });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(assessPronunciation).mockResolvedValue(result);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const button = (name: RegExp | string) => screen.getByRole("button", { name });
async function record() {
  await userEvent.click(button(/Bắt đầu ghi âm/));
  await userEvent.click(await screen.findByRole("button", { name: /Dừng/ }));
}

describe("PracticeClient", () => {
  it("records, releases the microphone and shows the score", async () => {
    render(<PracticeClient />);
    expect(button("Chấm điểm")).toHaveProperty("disabled", true);
    await record();
    expect(track.stop).toHaveBeenCalled();
    await userEvent.click(button("Chấm điểm"));

    const scores = await screen.findByRole("region", { name: "Kết quả" });
    expect(scores.textContent).toContain("72");
    expect(scores.textContent).toContain("ey 30");
    expect(assessPronunciation).toHaveBeenCalledWith({
      referenceText: "The weather is beautiful today.",
      audioBase64: btoa("sound"),
      mimeType: "audio/webm",
    });
  });

  it("drops the recording and score when the sentence changes", async () => {
    render(<PracticeClient />);
    await record();
    await userEvent.click(button("Chấm điểm"));
    await screen.findByRole("region", { name: "Kết quả" });

    await userEvent.click(button(/cup of coffee/));

    expect(screen.queryByRole("region", { name: "Kết quả" })).toBeNull();
    expect(button("Chấm điểm")).toHaveProperty("disabled", true);
  });

  it("shows the reason when scoring fails and allows a retry", async () => {
    vi.mocked(assessPronunciation).mockRejectedValueOnce(new ApiError("Không nghe thấy", 422));
    render(<PracticeClient />);
    await record();
    await userEvent.click(button("Chấm điểm"));
    expect((await screen.findByRole("alert")).textContent).toBe("Không nghe thấy");
    expect(button("Chấm điểm")).toHaveProperty("disabled", false);
  });

  it("explains a refused microphone", async () => {
    getUserMedia.mockRejectedValueOnce(new Error("denied"));
    render(<PracticeClient />);
    await userEvent.click(button(/Bắt đầu ghi âm/));
    expect((await screen.findByRole("alert")).textContent).toMatch(/quyền micro/);
  });

  it("turns the microphone off if the page is left during the permission prompt", async () => {
    let allow!: (stream: unknown) => void;
    getUserMedia.mockReturnValueOnce(new Promise((resolve) => (allow = resolve)));
    const { unmount } = render(<PracticeClient />);
    await userEvent.click(button(/Bắt đầu ghi âm/));
    unmount();
    allow({ getTracks: () => [track] });
    await waitFor(() => expect(track.stop).toHaveBeenCalled());
  });
});
