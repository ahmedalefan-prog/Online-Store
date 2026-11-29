// Single place for locale formatting: digits, calendar, time zone, money.
// Set APP_LOCALE once from docs/visual-direction.md / user settings; every helper reads it.

export type UiLang = "ar" | "fa";
/** latn = 0-9, arab = Arabic-Indic ٠-٩, arabext = Persian ۰-۹ */
export type Digits = "latn" | "arab" | "arabext";
export type CalendarSystem = "gregory" | "persian" | "islamic-umalqura";

export type MoneyUnit = {
  /** Label per UI language, e.g. { fa: "تومان", ar: "تومان" } */
  label: Record<UiLang, string>;
  /** Stored amounts are multiplied by this for display (Toman → Rial = 10). */
  factor: number;
  fractionDigits: number;
};

export type LocaleConfig = {
  lang: UiLang;
  digits: Digits;
  calendar: CalendarSystem;
  timeZone: string;
  money: MoneyUnit;
};

export const MONEY_UNITS = {
  toman: { label: { fa: "تومان", ar: "تومان" }, factor: 1, fractionDigits: 0 },
  rial: { label: { fa: "ریال", ar: "ريال" }, factor: 10, fractionDigits: 0 },
  iqd: { label: { fa: "دینار", ar: "دينار" }, factor: 1, fractionDigits: 0 },
} satisfies Record<string, MoneyUnit>;

/** Project default: Iran shop, Persian UI, Solar Hijri, Toman. */
export const APP_LOCALE: LocaleConfig = {
  lang: "fa",
  digits: "arabext",
  calendar: "persian",
  timeZone: "Asia/Tehran",
  money: MONEY_UNITS.toman,
};

/** Default digits per UI language when the user has not chosen. */
export const DEFAULT_DIGITS: Record<UiLang, Digits> = { fa: "arabext", ar: "arab" };

export function localeTag(cfg: LocaleConfig = APP_LOCALE): string {
  const base = cfg.lang === "fa" ? "fa-IR" : "ar";
  return `${base}-u-ca-${cfg.calendar}-nu-${cfg.digits}`;
}

export function formatNumber(value: number, fractionDigits = 1, cfg: LocaleConfig = APP_LOCALE): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(localeTag(cfg), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

/** Money stored in the base unit (e.g. whole Toman). Renders "۱۲۵٬۰۰۰ تومان". Wrap in <bdi>. */
export function formatMoney(amount: number | null | undefined, cfg: LocaleConfig = APP_LOCALE): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—";
  const shown = amount * cfg.money.factor;
  return `${formatNumber(shown, cfg.money.fractionDigits, cfg)} ${cfg.money.label[cfg.lang]}`;
}

/** Value + unit, e.g. "25.4 °C". Render it inside <ReadingValue> / <bdi dir="ltr">. */
export function formatReading(
  value: number | null | undefined,
  unit: string,
  fractionDigits = 1,
  cfg: LocaleConfig = APP_LOCALE,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, fractionDigits, cfg)} ${unit}`.trim();
}

export function formatDate(date: Date | string | number, cfg: LocaleConfig = APP_LOCALE): string {
  return new Intl.DateTimeFormat(localeTag(cfg), { dateStyle: "medium", timeZone: cfg.timeZone }).format(new Date(date));
}

export function formatDateTime(date: Date | string | number, cfg: LocaleConfig = APP_LOCALE): string {
  return new Intl.DateTimeFormat(localeTag(cfg), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: cfg.timeZone,
  }).format(new Date(date));
}

/** Start of the business day (00:00) in the configured time zone, as a Date. */
export function startOfLocalDay(at: Date | number = Date.now(), cfg: LocaleConfig = APP_LOCALE): Date {
  const d = new Date(at);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: cfg.timeZone,
    hourCycle: "h23",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const msIntoDay = ((get("hour") * 60 + get("minute")) * 60 + get("second")) * 1000 + d.getMilliseconds();
  return new Date(d.getTime() - msIntoDay);
}

const RELATIVE_STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 30],
  ["month", 12],
  ["year", Number.POSITIVE_INFINITY],
];

/** "قبل ٥ دقائق" / "۵ دقیقه پیش" relative to `now`. */
export function formatRelative(
  date: Date | string | number,
  now: number = Date.now(),
  cfg: LocaleConfig = APP_LOCALE,
): string {
  let delta = (new Date(date).getTime() - now) / 1000;
  const rtf = new Intl.RelativeTimeFormat(localeTag(cfg), { numeric: "auto" });
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(delta) < size) return rtf.format(Math.round(delta), unit);
    delta /= size;
  }
  return rtf.format(Math.round(delta), "year");
}

/** Convert any of the three digit systems in user input to Latin digits before parsing. */
export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[٬،,]/g, "");
}

/** Re-write Latin digits in an already formatted string (dates, times, ids) to the configured digit system. */
export function localizeDigits(input: string, cfg: LocaleConfig = APP_LOCALE): string {
  if (cfg.digits === "latn") return input;
  const base = cfg.digits === "arabext" ? 0x06f0 : 0x0660;
  return input.replace(/[0-9]/g, (c) => String.fromCharCode(base + Number(c)));
}
