import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGate } from "./AuthGate";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock("@/lib/config", async (original) => ({
  ...(await original<typeof import("@/lib/config")>()),
  AUTH_ENABLED: true,
}));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ auth }) }));

let changeSession: (event: string, session: unknown) => void;
beforeEach(() => {
  vi.resetAllMocks();
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.onAuthStateChange.mockImplementation((callback) => {
    changeSession = callback;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
});

const fill = async (submit: string) => {
  await userEvent.type(await screen.findByPlaceholderText("Email"), "a@b.co");
  await userEvent.type(screen.getByPlaceholderText(/Mật khẩu/), "secret1");
  await userEvent.click(screen.getByRole("button", { name: submit }));
};

describe("AuthGate", () => {
  it("hides the page until the user signs in", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    render(<AuthGate>private</AuthGate>);
    await fill("Đăng nhập");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@b.co", password: "secret1" });
    expect(screen.queryByText("private")).toBeNull();

    act(() => changeSession("SIGNED_IN", { access_token: "t" }));
    screen.getByText("private");
  });

  it("shows why signing in failed", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login" } });
    render(<AuthGate>private</AuthGate>);
    await fill("Đăng nhập");
    expect((await screen.findByRole("alert")).textContent).toBe("Invalid login");
  });

  it("asks for email confirmation after signing up", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    render(<AuthGate>private</AuthGate>);
    await userEvent.click(await screen.findByRole("button", { name: /Chưa có tài khoản/ }));
    await fill("Đăng ký");
    expect((await screen.findByRole("alert")).textContent).toMatch(/email xác nhận/);
  });
});
