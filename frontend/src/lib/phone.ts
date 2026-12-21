/**
 * Builds the E.164 signup number from the picked dial code and what the user typed.
 * The backend (PhoneUtil, libphonenumber) stays authoritative. Same rules as mobile/src/lib/phone.ts.
 */

/**
 * Côte d'Ivoire (2021) and Benin (2024) moved to 10-digit numbers whose leading 0 is part of
 * the number (+225 07 07 12 34 56), so it must not be stripped as a trunk prefix.
 */
const KEEPS_LEADING_ZERO = new Set(['+225', '+229']);

/** Strips spaces, dashes and dots, and a leading trunk "0"; a typed "+..." number is used as is. */
export function toE164(dialCode: string, local: string): string {
  const raw = local.trim();
  if (raw.startsWith('+')) return '+' + raw.slice(1).replace(/\D/g, '');
  const digits = raw.replace(/\D/g, '');
  return `${dialCode}${KEEPS_LEADING_ZERO.has(dialCode) ? digits : digits.replace(/^0/, '')}`;
}
