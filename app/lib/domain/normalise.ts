import { toLatinDigits } from "../format";

/** Search normalisation (FR-60): Latin digits, Persian letter forms, no ZWNJ/diacritics, lower case. */
export function normaliseSearch(s: string): string {
  return toLatinDigits(s)
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[‌‎‏]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Digits only without a leading 0 / 98 / +98, so "0912…", "+98912…" and "912…" match. */
export function phoneKey(s: string): string {
  return toLatinDigits(s).replace(/\D/g, "").replace(/^(0098|98|0)/, "");
}

/** Normalise an Iranian mobile/landline entry to E.164 (`09121234567` -> `+989121234567`); null when empty or not plausible. */
export function normalisePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = toLatinDigits(input).trim();
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (raw.startsWith("+") && !digits.startsWith("98")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  const local = digits.replace(/^(0098|98|0)/, "");
  if (local.length < 8 || local.length > 11) return null;
  return `+98${local}`;
}
/** The prototype shows Iranian numbers as `09…`; other countries keep E.164. */
export function displayPhone(e164: string | null | undefined): string | undefined {
  if (!e164) return undefined;
  return e164.startsWith("+98") ? `0${e164.slice(3)}` : e164;
}
