// Solar Hijri helpers on "YYYY/MM/DD" strings. The prototype clock is frozen (see TODAY).
export const TODAY = "1405/09/08"; // Sunday
export const NOW_TIME = "14:30";
export const YESTERDAY = "1405/09/07";

const LEAP_MOD33 = [1, 5, 9, 13, 17, 22, 26, 30];
export function isLeap(y: number): boolean {
  return LEAP_MOD33.includes(y % 33);
}
export function daysInMonth(y: number, m: number): number {
  if (m <= 6) return 31;
  if (m <= 11) return 30;
  return isLeap(y) ? 30 : 29;
}
export function parse(s: string): [number, number, number] {
  const [y, m, d] = s.split("/").map(Number);
  return [y, m, d];
}
export function pad(n: number): string {
  return String(n).padStart(2, "0");
}
export function toDays(s: string): number {
  const [y, m, d] = parse(s);
  let n = 0;
  for (let yy = 1400; yy < y; yy++) n += isLeap(yy) ? 366 : 365;
  for (let mm = 1; mm < m; mm++) n += daysInMonth(y, mm);
  return n + d - 1;
}
export function fromDays(n: number): string {
  let y = 1400;
  for (;;) {
    const len = isLeap(y) ? 366 : 365;
    if (n < len) break;
    n -= len;
    y++;
  }
  let m = 1;
  while (n >= daysInMonth(y, m)) {
    n -= daysInMonth(y, m);
    m++;
  }
  return `${y}/${pad(m)}/${pad(n + 1)}`;
}
export function addDays(s: string, k: number): string {
  return fromDays(toDays(s) + k);
}
export function diffDays(a: string, b: string): number {
  return toDays(a) - toDays(b);
}
export const WEEKDAYS_FA = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
export const WEEKDAYS_AR = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
export const MONTHS_FA = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
export const MONTHS_AR = ["فروردين", "أرديبهشت", "خرداد", "تير", "مرداد", "شهريور", "مهر", "آبان", "آذر", "دي", "بهمن", "إسفند"];

/** 0 = Saturday ... 6 = Friday. 1405/09/08 is a Sunday (index 1). */
export function weekdayIndex(s: string): number {
  const delta = diffDays(s, TODAY);
  return (((1 + delta) % 7) + 7) % 7;
}
export function monthOf(s: string): number {
  return parse(s)[1];
}

/** Same day-of-month `k` months later (clamped to the month length). */
export function addMonths(s: string, k: number): string {
  const [y, m, d] = parse(s);
  const total = y * 12 + (m - 1) + k;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}/${pad(nm)}/${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}
