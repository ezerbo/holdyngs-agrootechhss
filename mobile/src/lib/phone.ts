/**
 * Client-side pre-check of the signup phone number. The backend (PhoneUtil, libphonenumber)
 * stays authoritative: it requires a valid E.164 number from an African country.
 */
export type Country = { code: string; flag: string; name: string; iso: string; nsn: [number, number] };

/** Same list and order as the web register page (Burkina Faso first). `nsn` = national digits. */
export const COUNTRIES: Country[] = [
  { code: '+226', iso: 'BF', flag: '🇧🇫', name: 'Burkina Faso', nsn: [8, 8] },
  { code: '+225', iso: 'CI', flag: '🇨🇮', name: "Côte d'Ivoire", nsn: [10, 10] },
  { code: '+223', iso: 'ML', flag: '🇲🇱', name: 'Mali', nsn: [8, 8] },
  { code: '+227', iso: 'NE', flag: '🇳🇪', name: 'Niger', nsn: [8, 8] },
  { code: '+221', iso: 'SN', flag: '🇸🇳', name: 'Sénégal', nsn: [9, 9] },
  { code: '+229', iso: 'BJ', flag: '🇧🇯', name: 'Bénin', nsn: [8, 10] },
  { code: '+228', iso: 'TG', flag: '🇹🇬', name: 'Togo', nsn: [8, 8] },
  { code: '+237', iso: 'CM', flag: '🇨🇲', name: 'Cameroun', nsn: [9, 9] },
  { code: '+233', iso: 'GH', flag: '🇬🇭', name: 'Ghana', nsn: [9, 9] },
  { code: '+234', iso: 'NG', flag: '🇳🇬', name: 'Nigeria', nsn: [8, 10] },
];

/**
 * Builds the E.164 number from the picked dial code and what the user typed. Strips spaces,
 * dashes and dots, and a leading trunk "0" (like the web form). If the user typed a full
 * "+..." number, it is used as is.
 */
export function toE164(dialCode: string, local: string): string {
  const raw = local.trim();
  if (raw.startsWith('+')) return '+' + raw.slice(1).replace(/\D/g, '');
  const digits = raw.replace(/\D/g, '');
  return `${dialCode}${KEEPS_LEADING_ZERO.has(dialCode) ? digits : digits.replace(/^0/, '')}`;
}

/**
 * Côte d'Ivoire (2021) and Benin (2024) moved to 10-digit numbers whose leading 0 is part of
 * the number (+225 07 07 12 34 56), so it must not be stripped as a trunk prefix.
 */
const KEEPS_LEADING_ZERO = new Set(['+225', '+229']);

export type PhoneCheck = { ok: true; e164: string } | { ok: false; reason: 'empty' | 'format' | 'notAfrican' | 'length' };

export function checkPhone(dialCode: string, local: string): PhoneCheck {
  if (!local.trim()) return { ok: false, reason: 'empty' };
  const e164 = toE164(dialCode, local);
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) return { ok: false, reason: 'format' };
  // Every African calling code starts with +2 (Egypt +20, Morocco +212, ... Somalia +252).
  // The backend does the exact per-country check.
  if (!e164.startsWith('+2') || e164.startsWith('+29')) {
    // +290 (St Helena) and +297/+298/+299 (Aruba, Faroe, Greenland) share the prefix; only +290 is African.
    if (!e164.startsWith('+290')) return { ok: false, reason: 'notAfrican' };
  }
  const known = COUNTRIES.find(c => e164.startsWith(c.code));
  if (known) {
    const n = e164.length - known.code.length;
    if (n < known.nsn[0] || n > known.nsn[1]) return { ok: false, reason: 'length' };
  }
  return { ok: true, e164 };
}
