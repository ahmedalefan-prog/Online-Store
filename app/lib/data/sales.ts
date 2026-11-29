// Sales trend for Home. Prototype: fixtures. Phase 5: the same shape from local storage / SQL.
import { SALES_30D, SALES_TODAY_CUMULATIVE, SALES_YESTERDAY } from "@/lib/fixtures/shop";
import { fromDays, toDays, TODAY } from "@/lib/jalali";

export type Range = "today" | "7" | "30";
export type SalesPoint = { label: string; v: number | null };
export type SalesSeries = { points: SalesPoint[]; average: number; yesterday: number; today: number };

export function salesSeries(range: Range): SalesSeries {
  const today = SALES_30D[SALES_30D.length - 1] ?? 0;
  if (range === "today") {
    const pts = SALES_TODAY_CUMULATIVE.map((p) => ({ label: p.hour, v: p.v as number | null }));
    return { points: pts, average: 0, yesterday: SALES_YESTERDAY, today };
  }
  const n = range === "7" ? 7 : 30;
  const vals = SALES_30D.slice(-n);
  const points = vals.map((v, i) => ({ label: fromDays(toDays(TODAY) - (n - 1 - i)), v }));
  const real = vals.filter((v): v is number => v !== null);
  return { points, average: Math.round(real.reduce((s, v) => s + v, 0) / real.length), yesterday: SALES_YESTERDAY, today };
}
