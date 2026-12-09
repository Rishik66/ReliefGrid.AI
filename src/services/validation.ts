/**
 * Centralized input sanitization and strict schema validation helpers
 * for user-facing ReliefGrid forms and API payloads.
 */

const SCRIPT_TAG_RE = /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi;
const HTML_TAG_RE = /<[^>]*>/g;

function stripControlChars(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    out += code < 32 || code === 127 ? ' ' : str[i];
  }
  return out;
}

/**
 * Strips script blocks, HTML tags, and control characters from untrusted text,
 * trims whitespace, and enforces a strict character length limit.
 */
export function sanitizeText(input: unknown, maxLength = 300): string {
  if (typeof input !== 'string') return '';
  return stripControlChars(
    input.replace(SCRIPT_TAG_RE, ' ').replace(HTML_TAG_RE, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates and sanitizes an AI Assistant prompt string.
 */
export function validatePromptInput(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const clean = sanitizeText(raw, 800);
  if (!clean) {
    return { ok: false, error: 'Please type a question for ReliefGrid AI.' };
  }
  return { ok: true, value: clean };
}

/**
 * Validates a city name search query before calling Nominatim / OSM APIs.
 */
export function validateCityQuery(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const clean = sanitizeText(raw, 100);
  if (clean.length < 2) {
    return { ok: false, error: 'Enter at least 2 characters for the city name.' };
  }
  if (!/[a-zA-Z0-9\p{L}]/u.test(clean)) {
    return { ok: false, error: 'City query must include letters or numbers.' };
  }
  return { ok: true, value: clean };
}

/**
 * Validates positive integer supply/delivery quantities within safe bounds.
 */
export function validateQuantityInput(
  raw: unknown,
  maxAllowed = 50000,
): { ok: true; value: number } | { ok: false; error: string } {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1) {
    return { ok: false, error: 'Quantity must be a whole number of at least 1.' };
  }
  if (num > maxAllowed) {
    return {
      ok: false,
      error: `Quantity (${num}) exceeds maximum allowed (${maxAllowed}).`,
    };
  }
  return { ok: true, value: num };
}

/**
 * Validates operator email addresses on Settings / cloud sync forms.
 */
export function validateEmailInput(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const clean = sanitizeText(raw, 160).toLowerCase();
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRe.test(clean)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: clean };
}
