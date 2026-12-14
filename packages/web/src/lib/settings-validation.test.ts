import { describe, expect, it } from "vitest";
import { validateSettingsInput, type SettingsValidationInput } from "./settings-validation";

const base: SettingsValidationInput = {
  birthYear: "",
  country: "",
  locale: "",
  gender: "",
  occupation: "",
  industry: "",
  workRole: "",
  primaryUse: "",
  referral: "",
  distractionDomainCount: 0,
  blockedDomainCount: 0,
};

describe("validateSettingsInput", () => {
  it("accepts empty input and normalises to nulls", () => {
    expect(validateSettingsInput(base, 2026)).toEqual({
      ok: true,
      error: null,
      birth_year: null,
      country_code: null,
      locale: null,
      gender_identity: null,
      occupation: null,
      industry: null,
      work_role: null,
      primary_use_case: null,
      referral_source: null,
    });
  });

  it("accepts valid values, upper-cases country and trims text", () => {
    const result = validateSettingsInput(
      { ...base, birthYear: "1990", country: " gb ", locale: " en-GB ", occupation: " Engineer " },
      2026
    );
    expect(result.error).toBeNull();
    if (result.ok) {
      expect(result.birth_year).toBe(1990);
      expect(result.country_code).toBe("GB");
      expect(result.locale).toBe("en-GB");
      expect(result.occupation).toBe("Engineer");
    }
  });

  it.each([
    [{ birthYear: "1899" }, "Birth year must be between 1900 and 2026."],
    [{ birthYear: "2027" }, "Birth year must be between 1900 and 2026."],
    [{ birthYear: "abc" }, "Birth year must be between 1900 and 2026."],
    [{ country: "GBR" }, "Country must be a 2-letter ISO code (choose from the list or enter one below)."],
    [{ country: "G1" }, "Country must be a 2-letter ISO code (choose from the list or enter one below)."],
    [{ locale: "x".repeat(36) }, "Locale tag is too long (max 35 characters)."],
    [{ gender: "x".repeat(81) }, "Gender identity text is too long (max 80 characters)."],
    [{ occupation: "x".repeat(101) }, "Occupation is too long (max 100 characters)."],
    [{ industry: "x".repeat(101) }, "Industry is too long (max 100 characters)."],
    [{ workRole: "x".repeat(81) }, "Role type is too long (max 80 characters)."],
    [{ primaryUse: "x".repeat(201) }, "Use case description is too long (max 200 characters)."],
    [{ referral: "x".repeat(101) }, "Referral source is too long (max 100 characters)."],
    [
      { distractionDomainCount: 101 },
      "Too many distraction domains (max 100). Remove some presets or custom lines.",
    ],
    [{ blockedDomainCount: 101 }, "Too many never-track domains (max 100). Remove some lines from the blocklist."],
  ] as [Partial<SettingsValidationInput>, string][])("rejects %o", (patch, message) => {
    expect(validateSettingsInput({ ...base, ...patch }, 2026)).toEqual({ ok: false, error: message });
  });

  it("accepts values exactly at each limit", () => {
    const result = validateSettingsInput(
      {
        ...base,
        birthYear: "1900",
        locale: "x".repeat(35),
        gender: "x".repeat(80),
        occupation: "x".repeat(100),
        primaryUse: "x".repeat(200),
        distractionDomainCount: 100,
        blockedDomainCount: 100,
      },
      2026
    );
    expect(result.error).toBeNull();
  });
});
