import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GenerateReportButton } from "./generate-report-button";

const pushMock = vi.fn();
const refreshMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: getSessionMock } }),
}));

const DATE = "2026-01-05";

function sessionWithToken() {
  getSessionMock.mockResolvedValue({ data: { session: { access_token: "test-token" } } });
}

describe("GenerateReportButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionWithToken();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("idle: shows the generate label and is enabled", () => {
    render(<GenerateReportButton date={DATE} />);
    const button = screen.getByRole("button", { name: `Generate report · ${DATE}` });
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it("working then slow: label changes and the Still working hint appears after ~15s", async () => {
    vi.useFakeTimers();
    let resolveFetch: (v: unknown) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((resolve) => (resolveFetch = resolve)))
    );
    render(<GenerateReportButton date={DATE} />);
    fireEvent.click(screen.getByRole("button"));
    // Let getSession resolve so loading starts.
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Generating…" })).toBeTruthy();
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    expect(screen.getByRole("button", { name: "Still generating…" })).toBeTruthy();
    expect(screen.getByText(/Still working/)).toBeTruthy();

    await act(async () => {
      resolveFetch({ ok: true, json: async () => ({}) });
    });
    expect(pushMock).toHaveBeenCalledWith(`/dashboard/reports/${DATE}`);
  });

  it("success: navigates to the report and re-enables", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ data: { date: DATE } }) }))
    );
    render(<GenerateReportButton date={DATE} />);
    fireEvent.click(screen.getByRole("button"));
    await act(async () => {});
    expect(pushMock).toHaveBeenCalledWith(`/dashboard/reports/${DATE}`);
    expect(refreshMock).toHaveBeenCalled();
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);
  });

  it("error: maps the API error body to a visible message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        json: async () => ({ error: "Daily report generation limit reached", code: "report_daily_limit" }),
      }))
    );
    render(<GenerateReportButton date={DATE} />);
    fireEvent.click(screen.getByRole("button"));
    await act(async () => {});
    expect(screen.getByText("Daily report generation limit reached")).toBeTruthy();
    expect(pushMock).not.toHaveBeenCalled();
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);
  });

  it("error: falls back when the API error body has no message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, json: async () => ({}) }))
    );
    render(<GenerateReportButton date={DATE} />);
    fireEvent.click(screen.getByRole("button"));
    await act(async () => {});
    expect(screen.getByText("Generation failed")).toBeTruthy();
  });

  it("error: network failure shows the connection message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      })
    );
    render(<GenerateReportButton date={DATE} />);
    fireEvent.click(screen.getByRole("button"));
    await act(async () => {});
    expect(screen.getByText(/Could not reach the API/)).toBeTruthy();
  });

  it("error: signed-out session asks the user to sign in again and never calls the API", async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<GenerateReportButton date={DATE} />);
    fireEvent.click(screen.getByRole("button"));
    await act(async () => {});
    expect(screen.getByText("Sign in again.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
