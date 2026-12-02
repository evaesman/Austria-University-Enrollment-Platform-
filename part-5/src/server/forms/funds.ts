/**
 * Proof-of-funds calculator for the Track A residence permit (S6, config section 8.3):
 * monthly amount by age at semester start × 12, plus the part of the monthly rent above the
 * threshold × 12. Pure; values come from admin-editable config with their source and date.
 */
export type FundsConfig = { monthlyUnder24: number; monthly24plus: number; rentThreshold: number };
export type FundsResult = { age: number; monthly: number; months: number; rentExtraMonthly: number; total: number };

export function ageOn(dateOfBirth: Date, on: Date): number {
  let age = on.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const m = on.getUTCMonth() - dateOfBirth.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < dateOfBirth.getUTCDate())) age--;
  return age;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function requiredFunds(cfg: FundsConfig, dateOfBirth: Date, semesterStart: Date, monthlyRent: number, months = 12): FundsResult {
  const age = ageOn(dateOfBirth, semesterStart);
  const monthly = age >= 24 ? cfg.monthly24plus : cfg.monthlyUnder24;
  const rentExtraMonthly = round2(Math.max(0, (Number.isFinite(monthlyRent) ? monthlyRent : 0) - cfg.rentThreshold));
  return { age, monthly, months, rentExtraMonthly, total: round2((monthly + rentExtraMonthly) * months) };
}
