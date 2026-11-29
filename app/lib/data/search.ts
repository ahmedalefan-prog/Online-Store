import { toLatinDigits } from "../format";

/** Search normalisation (FR-60): Latin digits, Persian letter forms, no ZWNJ, no diacritics, lower case. */
export function normText(s: string): string {
  return toLatinDigits(s)
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[‌‎‏]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
/** Digits only, without a leading 0 / 98 / +98, so "0912…", "+98912…" and "912…" match. */
export function phoneKey(s: string): string {
  const d = toLatinDigits(s).replace(/\D/g, "");
  return d.replace(/^(0098|98|0)/, "");
}
