import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SignupPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { setSession: vi.fn(async () => ({ error: null })) } }),
}));

describe("SignupPage password checklist", () => {
  it("starts with every rule unmet and submit disabled", () => {
    render(<SignupPage />);
    for (const label of [
      "At least 12 characters",
      "At least one uppercase letter",
      "At least one lowercase letter",
      "At least one number",
      "At least one special character",
    ]) {
      expect(screen.getByText(new RegExp(label)).textContent).toContain("•");
    }
    expect((screen.getByRole("button", { name: "Sign up" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("ticks rules off as the password improves and enables submit when all pass", () => {
    render(<SignupPage />);
    const password = document.getElementById("signup-password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: "abcdefghijkl" } });
    expect(screen.getByText(/At least 12 characters/).textContent).toContain("✓");
    expect(screen.getByText(/At least one uppercase letter/).textContent).toContain("•");
    expect((screen.getByRole("button", { name: "Sign up" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(password, { target: { value: "VeryStrong#2026" } });
    for (const label of ["uppercase", "lowercase", "number", "special character"]) {
      expect(screen.getByText(new RegExp(label)).textContent).toContain("✓");
    }
    expect((screen.getByRole("button", { name: "Sign up" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
