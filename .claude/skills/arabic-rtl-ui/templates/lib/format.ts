// Single place for Arabic number/date formatting. Change DIGITS once for the whole app.
export const LOCALE = "ar-IQ";
export const DIGITS: "latn" | "arab" = "latn";
export const TIME_ZONE = "Asia/Baghdad";

const localeTag = `${LOCALE}-u-nu-${DIGITS}`;

export function formatNumber(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(localeTag, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

/** Value + unit as one string, e.g. "25.4 °C". Render it inside <ReadingValue> / <bdi dir="ltr">. */
export function formatReading(value: number | null | undefined, unit: string, fractionDigits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, fractionDigits)} ${unit}`.trim();
}

export function formatDateTime(date: Date | string | number): string {
  return new Intl.DateTimeFormat(localeTag, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(new Date(date));
}

const RELATIVE_STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 30],
  ["month", 12],
  ["year", Number.POSITIVE_INFINITY],
];

/** "قبل 5 دقائق" style text relative to `now`. */
export function formatRelative(date: Date | string | number, now: number = Date.now()): string {
  let delta = (new Date(date).getTime() - now) / 1000;
  const rtf = new Intl.RelativeTimeFormat(localeTag, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(delta) < size) return rtf.format(Math.round(delta), unit);
    delta /= size;
  }
  return rtf.format(Math.round(delta), "year");
}
