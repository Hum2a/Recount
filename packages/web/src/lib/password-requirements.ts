export type PasswordRequirement = { label: string; met: boolean };

/** Checklist shown on signup; mirrors the API strong-password policy. */
export function getPasswordRequirements(password: string): PasswordRequirement[] {
  return [
    { label: "At least 12 characters", met: password.length >= 12 },
    { label: "At least one uppercase letter", met: /[A-Z]/.test(password) },
    { label: "At least one lowercase letter", met: /[a-z]/.test(password) },
    { label: "At least one number", met: /[0-9]/.test(password) },
    { label: "At least one special character", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function isPasswordValid(password: string): boolean {
  return getPasswordRequirements(password).every((r) => r.met);
}
