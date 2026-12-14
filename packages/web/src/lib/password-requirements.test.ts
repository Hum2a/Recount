import { describe, expect, it } from "vitest";
import { getPasswordRequirements, isPasswordValid } from "./password-requirements";

describe("password requirements", () => {
  it("marks nothing met for an empty password", () => {
    expect(getPasswordRequirements("").every((r) => !r.met)).toBe(true);
    expect(isPasswordValid("")).toBe(false);
  });

  it("tracks each rule independently", () => {
    const met = Object.fromEntries(getPasswordRequirements("abcdefghijkl").map((r) => [r.label, r.met]));
    expect(met).toEqual({
      "At least 12 characters": true,
      "At least one uppercase letter": false,
      "At least one lowercase letter": true,
      "At least one number": false,
      "At least one special character": false,
    });
  });

  it("accepts a password meeting every rule", () => {
    expect(isPasswordValid("VeryStrong#2026")).toBe(true);
  });

  it("rejects an otherwise strong password under 12 characters", () => {
    expect(isPasswordValid("Aa1!short")).toBe(false);
  });
});
