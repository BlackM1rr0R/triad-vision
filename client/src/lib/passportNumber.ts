/**
 * Passport number format by issuing country. Mirror of server/src/lib/passport/number.ts: keep both in step.
 * The server is the authority; this only gives an inline error before submit.
 */
export const PASSPORT_COUNTRIES = ['AZ', 'GE', 'TR', 'UA', 'RU', 'KZ', 'UZ', 'PK', 'IN', 'NG', 'BD', 'EG', 'PH', 'KE', 'OTHER'] as const;
export type PassportCountry = (typeof PASSPORT_COUNTRIES)[number];

const RULES: Record<Exclude<PassportCountry, 'OTHER'>, RegExp> = {
  AZ: /^(C\d{8}|AA\d{7})$/, // C01234567; older AA1234567
  GE: /^(\d{2}[A-Z]{2}\d{5}|\d{9})$/, // 2 digits + 2 letters + 5 digits, or 9 digits (deliberately loose)
  TR: /^U\d{8}$/,
  UA: /^[A-Z]{2}\d{6}$/,
  RU: /^\d{9}$/,
  KZ: /^N\d{8}$/,
  UZ: /^[A-Z]{2}\d{7}$/,
  // International candidates (lib/countries): kept deliberately loose — old and new (e-passport) series both pass.
  PK: /^[A-Z]{2}\d{7}$/, // AB1234567
  IN: /^[A-Z]\d{7}$/, // A1234567
  NG: /^[A-Z]\d{8}$/, // A12345678
  BD: /^([A-Z]{2}\d{7}|[A-Z]\d{8})$/, // machine-readable AB1234567, e-passport A12345678
  EG: /^[A-Z]\d{8}$/, // A12345678
  PH: /^(P\d{7}[A-Z]|[A-Z]{2}\d{7})$/, // P1234567A (since 2016), older EB1234567
  KE: /^[A-Z]{1,2}\d{7}$/, // A1234567, e-passport AK1234567
};

/** Unknown country / none given: 6–9 letters or digits, at least 5 of them digits. */
const generic = (v: string) => /^[A-Z0-9]{6,9}$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 5;

/** Trim, drop spaces and dashes, upper-case. */
export const normalizePassportNumber = (value: string): string => value.trim().replace(/[\s-]/g, '').toUpperCase();

export const validatePassportNumber = (
  value: string,
  country?: string | null,
): { ok: true; value: string } | { ok: false; code: 'PASSPORT_NUMBER_INVALID' } => {
  const v = normalizePassportNumber(value ?? '');
  const rule = country && country in RULES ? RULES[country as keyof typeof RULES] : null;
  return (rule ? rule.test(v) : generic(v)) ? { ok: true, value: v } : { ok: false, code: 'PASSPORT_NUMBER_INVALID' };
};
