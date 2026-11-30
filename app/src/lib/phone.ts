export const RU_PHONE_PREFIX = "+7 ";

/**
 * Extracts up to 10 national digits (after +7) from arbitrary user input or paste.
 * Drops leading country code (+7, 7 when >= 11 digits, or 8).
 */
export function extractRuPhoneDigits(raw: string): string {
  const trimmed = raw.trimStart();
  const withoutPrefix = trimmed.startsWith("+7") ? trimmed.slice(2) : trimmed;
  let digits = withoutPrefix.replace(/\D/g, "");

  if (digits.startsWith("8")) {
    digits = digits.slice(1);
  } else if (digits.length >= 11 && digits.startsWith("7")) {
    digits = digits.slice(1);
  }

  return digits.slice(0, 10);
}

/**
 * Formats a Russian phone number as "+7 (999) 111-22-33" (or "+7 " when empty).
 * Closing parenthesis is added only once the 4th digit is present so Backspace never sticks.
 */
export function formatRuPhone(raw: string): string {
  const d = extractRuPhoneDigits(raw);
  if (d.length === 0) return RU_PHONE_PREFIX;
  if (d.length <= 3) return `${RU_PHONE_PREFIX}(${d}`;
  if (d.length <= 6) return `${RU_PHONE_PREFIX}(${d.slice(0, 3)}) ${d.slice(3)}`;
  if (d.length <= 8) return `${RU_PHONE_PREFIX}(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return `${RU_PHONE_PREFIX}(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8)}`;
}

/**
 * Returns "+7XXXXXXXXXX" for a phone number (or "" when no digits are present).
 */
export function normalizeRuPhone(raw: string): string {
  const d = extractRuPhoneDigits(raw);
  return d ? `+7${d}` : "";
}

export function isCompleteRuPhone(raw: string): boolean {
  return extractRuPhoneDigits(raw).length === 10;
}
