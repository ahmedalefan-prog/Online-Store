// Time rules (ADR-003): instants are UTC ISO strings; the business day is the Asia/Tehran calendar date,
// computed with a FIXED +03:30 offset (Iran has no DST since 2022) so an outdated WebView tz database cannot shift it.
import { fromDays, toDays, TODAY as PROTO_TODAY } from "../jalali";

export const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type Instant = Date | number | string;
const ms = (t: Instant) => (t instanceof Date ? t.getTime() : typeof t === "number" ? t : Date.parse(t));

/** UTC ISO instant, always 24 chars (`2026-11-29T10:30:00.000Z`) so text order = time order. */
export const toIso = (t: Instant): string => new Date(ms(t)).toISOString();

/** Gregorian calendar date `YYYY-MM-DD` in Tehran at that instant. */
export function tehranDate(t: Instant): string {
  return new Date(ms(t) + TEHRAN_OFFSET_MS).toISOString().slice(0, 10);
}
/** `{date, hour, minute}` of the instant in Tehran, 24-hour clock. */
export function tehranParts(t: Instant): { date: string; hour: number; minute: number; hhmm: string } {
  const d = new Date(ms(t) + TEHRAN_OFFSET_MS);
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  return { date: d.toISOString().slice(0, 10), hour, minute, hhmm: `${String(hour).padStart(2, "0")}${String(minute).padStart(2, "0")}` };
}
/** The instant of `HH:mm` on a Tehran date. */
export function tehranInstant(date: string, hhmm = "12:00"): string {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + ((h * 60 + m) * 60_000) - TEHRAN_OFFSET_MS).toISOString();
}

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00.000Z`) / DAY_MS);
export function addDaysIso(iso: string, k: number): string {
  return new Date(Date.parse(`${iso}T00:00:00.000Z`) + k * DAY_MS).toISOString().slice(0, 10);
}
export const diffDaysIso = (a: string, b: string) => dayNumber(a) - dayNumber(b);
export function isValidIsoDate(s: unknown): s is string {
  return typeof s === "string" && ISO_DATE.test(s) && new Date(`${s}T00:00:00.000Z`).toISOString().slice(0, 10) === s;
}

/**
 * Business date of a new write (FR-46): the Tehran date, but never on or before the last closed day.
 * A payment recorded after yesterday was closed belongs to today even at 00:10; one recorded on a closed
 * day (clock still on that day) moves to the next day.
 */
export function businessDate(now: Instant, lastClosed: string | null): string {
  const d = tehranDate(now);
  if (!lastClosed) return d;
  const min = addDaysIso(lastClosed, 1);
  return d < min ? min : d;
}

// ---- Solar Hijri bridge (presentation helpers; the prototype calendar of lib/jalali.ts) ----
const ANCHOR_ISO = "2026-11-29"; // = PROTO_TODAY (1405/09/08, a Sunday)
export function isoToSolar(iso: string): string {
  return fromDays(toDays(PROTO_TODAY) + dayNumber(iso) - dayNumber(ANCHOR_ISO));
}
export function solarToIso(solar: string): string {
  return addDaysIso(ANCHOR_ISO, toDays(solar) - toDays(PROTO_TODAY));
}
