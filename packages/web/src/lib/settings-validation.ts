export type SettingsValidationInput = {
  birthYear: string;
  country: string | null;
  locale: string | null;
  gender: string | null;
  occupation: string | null;
  industry: string | null;
  workRole: string | null;
  primaryUse: string | null;
  referral: string | null;
  distractionDomainCount: number;
  blockedDomainCount: number;
};

export type SettingsValidationResult =
  | { ok: false; error: string }
  | {
      ok: true;
      error: null;
      birth_year: number | null;
      country_code: string | null;
      locale: string | null;
      gender_identity: string | null;
      occupation: string | null;
      industry: string | null;
      work_role: string | null;
      primary_use_case: string | null;
      referral_source: string | null;
    };

const TEXT_LIMITS: {
  key: "locale" | "gender" | "occupation" | "industry" | "workRole" | "primaryUse" | "referral";
  max: number;
  message: string;
}[] = [
  { key: "locale", max: 35, message: "Locale tag is too long (max 35 characters)." },
  { key: "gender", max: 80, message: "Gender identity text is too long (max 80 characters)." },
  { key: "occupation", max: 100, message: "Occupation is too long (max 100 characters)." },
  { key: "industry", max: 100, message: "Industry is too long (max 100 characters)." },
  { key: "workRole", max: 80, message: "Role type is too long (max 80 characters)." },
  { key: "primaryUse", max: 200, message: "Use case description is too long (max 200 characters)." },
  { key: "referral", max: 100, message: "Referral source is too long (max 100 characters)." },
];

/**
 * Validation for the settings profile form, extracted from the settings page
 * so it can be unit-tested. Messages and check order match the page exactly.
 */
export function validateSettingsInput(
  input: SettingsValidationInput,
  currentYear: number = new Date().getFullYear()
): SettingsValidationResult {
  const y = input.birthYear.trim();
  let birth_year: number | null = null;
  if (y) {
    const n = Number.parseInt(y, 10);
    if (Number.isNaN(n) || n < 1900 || n > currentYear) {
      return { ok: false, error: `Birth year must be between 1900 and ${currentYear}.` };
    }
    birth_year = n;
  }

  let country_code: string | null = null;
  if (input.country) {
    const cc = input.country.trim().toUpperCase();
    if (cc.length !== 2 || !/^[A-Z]{2}$/.test(cc)) {
      return { ok: false, error: "Country must be a 2-letter ISO code (choose from the list or enter one below)." };
    }
    country_code = cc;
  }

  for (const { key, max, message } of TEXT_LIMITS) {
    const value = input[key];
    if (value && value.length > max) return { ok: false, error: message };
  }

  if (input.distractionDomainCount > 100) {
    return { ok: false, error: "Too many distraction domains (max 100). Remove some presets or custom lines." };
  }
  if (input.blockedDomainCount > 100) {
    return { ok: false, error: "Too many never-track domains (max 100). Remove some lines from the blocklist." };
  }

  const trimmedOrNull = (v: string | null) => v?.trim() || null;
  return {
    ok: true,
    error: null,
    birth_year,
    country_code,
    locale: trimmedOrNull(input.locale),
    gender_identity: trimmedOrNull(input.gender),
    occupation: trimmedOrNull(input.occupation),
    industry: trimmedOrNull(input.industry),
    work_role: trimmedOrNull(input.workRole),
    primary_use_case: trimmedOrNull(input.primaryUse),
    referral_source: trimmedOrNull(input.referral),
  };
}
