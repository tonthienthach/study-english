import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createWord,
  listAssessments,
  listDueWords,
  listWords,
  reviewWord,
  type VocabWord,
} from "@/lib/api";
import { HistoryClient } from "./HistoryClient";
import { ReviewClient } from "./ReviewClient";
import { WordsClient } from "./WordsClient";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  createWord: vi.fn(),
  listAssessments: vi.fn(),
  listDueWords: vi.fn(),
  listWords: vi.fn(),
  reviewWord: vi.fn(),
}));

const word = (term: string, meaning: string): VocabWord => ({
  id: term,
  term,
  meaning,
  createdAt: "2026-01-01T00:00:00Z",
  box: 0,
  dueAt: "2026-01-01T00:00:00Z",
});
const click = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));

afterEach(() => vi.resetAllMocks());

describe("WordsClient", () => {
  it("adds a trimmed word to the list and empties the form", async () => {
    vi.mocked(listWords).mockResolvedValue([word("dog", "chó")]);
    vi.mocked(createWord).mockResolvedValue(word("cat", "mèo"));
    render(<WordsClient />);
    await screen.findByText("dog");

    await userEvent.type(screen.getByLabelText("Từ"), " cat ");
    await userEvent.type(screen.getByLabelText("Nghĩa"), "mèo");
    await click("Thêm");

    await screen.findByText("cat");
    expect(createWord).toHaveBeenCalledWith({ term: "cat", meaning: "mèo" });
    expect(screen.getByLabelText("Từ")).toHaveProperty("value", "");
  });

  it("loads older words on request until there are none left", async () => {
    const page = Array.from({ length: 50 }, (_, i) => word(`w${i}`, "x"));
    vi.mocked(listWords).mockResolvedValueOnce(page).mockResolvedValueOnce([word("oldest", "x")]);
    render(<WordsClient />);
    await click("Xem thêm");
    await screen.findByText("oldest");
    expect(listWords).toHaveBeenLastCalledWith("w49");
    expect(screen.getAllByRole("listitem")).toHaveLength(51);
    expect(screen.queryByRole("button", { name: "Xem thêm" })).toBeNull();
  });

  it("keeps the typed text when saving fails", async () => {
    vi.mocked(listWords).mockResolvedValue([]);
    vi.mocked(createWord).mockRejectedValue(new ApiError("Lỗi mạng", 0));
    render(<WordsClient />);
    await screen.findByText("Chưa có từ nào.");
    await userEvent.type(screen.getByLabelText("Từ"), "cat");
    await userEvent.type(screen.getByLabelText("Nghĩa"), "mèo");
    await click("Thêm");
    expect((await screen.findByRole("alert")).textContent).toBe("Lỗi mạng");
    expect(screen.getByLabelText("Từ")).toHaveProperty("value", "cat");
  });
});

describe("ReviewClient", () => {
  it("hides the meaning until asked, then walks through the due words", async () => {
    vi.mocked(listDueWords).mockResolvedValue([word("dog", "chó"), word("cat", "mèo")]);
    vi.mocked(reviewWord).mockResolvedValue(word("dog", "chó"));
    render(<ReviewClient />);
    await screen.findByText("dog");
    expect(screen.queryByText("chó")).toBeNull();

    await click("Hiện nghĩa");
    screen.getByText("chó");
    await click("Nhớ");
    await screen.findByText("cat");
    expect(screen.queryByText("mèo")).toBeNull();
    await click("Hiện nghĩa");
    await click("Quên");

    await screen.findByText(/đã ôn 2 từ/);
    expect(vi.mocked(reviewWord).mock.calls).toEqual([["dog", true], ["cat", false]]);
  });

  it("stays on the word when saving the answer fails", async () => {
    vi.mocked(listDueWords).mockResolvedValue([word("dog", "chó")]);
    vi.mocked(reviewWord).mockRejectedValue(new ApiError("Lỗi mạng", 0));
    render(<ReviewClient />);
    await click("Hiện nghĩa");
    await click("Nhớ");
    expect((await screen.findByRole("alert")).textContent).toBe("Lỗi mạng");
    screen.getByText("dog");
  });

  it("says when nothing is due", async () => {
    vi.mocked(listDueWords).mockResolvedValue([]);
    render(<ReviewClient />);
    await screen.findByText(/không có từ nào cần ôn/);
  });
});

describe("HistoryClient", () => {
  it("lists past assessments with their score", async () => {
    vi.mocked(listAssessments).mockResolvedValue([
      {
        id: "1",
        referenceText: "Good morning.",
        createdAt: "2026-01-01T00:00:00Z",
        overall: 71.6,
        accuracy: 70,
        fluency: 70,
        completeness: 75,
        words: [],
      },
    ]);
    render(<HistoryClient />);
    const item = await screen.findByRole("listitem");
    expect(item.querySelector("summary")?.textContent).toMatch(/Good morning\..*72$/);
  });

  it("shows an error instead of an empty history", async () => {
    vi.mocked(listAssessments).mockRejectedValue(new ApiError("Lỗi mạng", 0));
    render(<HistoryClient />);
    expect((await screen.findByRole("alert")).textContent).toBe("Lỗi mạng");
  });
});
