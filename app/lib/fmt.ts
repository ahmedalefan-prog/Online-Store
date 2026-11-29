import { formatMoney, formatNumber, localizeDigits, type LocaleConfig } from "./format";
import { MONTHS_AR, MONTHS_FA, WEEKDAYS_AR, WEEKDAYS_FA, monthOf, parse, weekdayIndex } from "./jalali";

/** Every number, money amount and Solar date the UI shows goes through one of these (docs/screens.md section 0). */
export function makeFmt(cfg: LocaleConfig) {
  const fa = cfg.lang === "fa";
  const digits = (s: string | number) => localizeDigits(String(s), cfg);
  return {
    cfg,
    money: (n: number) => formatMoney(n, cfg),
    /** The money number alone (the big figures show the unit beside it, smaller). */
    amount: (n: number) => formatNumber(n * cfg.money.factor, cfg.money.fractionDigits, cfg),
    /** Number with unit but no grouping surprises: whole numbers only. */
    num: (n: number) => formatNumber(n, 0, cfg),
    /** Ids, order numbers, sizes: digits only, no thousands separator. */
    id: (n: string | number) => digits(n),
    digits,
    unit: cfg.money.label[cfg.lang],
    date: (s: string) => digits(s),
    time: (s: string) => digits(s),
    weekday: (s: string) => (fa ? WEEKDAYS_FA : WEEKDAYS_AR)[weekdayIndex(s)],
    /** "یکشنبه ۸ آذر" */
    dateLong: (s: string) => {
      const [, , d] = parse(s);
      return `${(fa ? WEEKDAYS_FA : WEEKDAYS_AR)[weekdayIndex(s)]} ${digits(d)} ${(fa ? MONTHS_FA : MONTHS_AR)[monthOf(s) - 1]}`;
    },
    /** "۱۰ آذر" */
    dayMonth: (s: string) => `${digits(parse(s)[2])} ${(fa ? MONTHS_FA : MONTHS_AR)[monthOf(s) - 1]}`,
    monthName: (m: number) => (fa ? MONTHS_FA : MONTHS_AR)[m - 1],
  };
}
export type Fmt = ReturnType<typeof makeFmt>;
