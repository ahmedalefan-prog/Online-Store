// Report figures. Today uses the same constants as Home and Close-the-day so the three screens agree;
// the week and the 30 days come from the daily sales series. Phase 5 replaces this with queries.
import { DAY, HOME, SALES_30D } from "../fixtures/shop";
import { addDays, TODAY } from "../jalali";
import type { Method, Order, Product, Source } from "../types";
import { customerDebt, orderTotals } from "./orders";
import { totalStock } from "./products";

export type ReportRange = "day" | "week" | "month";
export const RANGE_DAYS: Record<ReportRange, number> = { day: 1, week: 7, month: 30 };
const PROFIT_RATIO = DAY.grossProfit / DAY.netSales;

export function rangeFrom(range: ReportRange) {
  return addDays(TODAY, -(RANGE_DAYS[range] - 1));
}

export function salesTotal(range: ReportRange) {
  if (range === "day") return HOME.netSales;
  return SALES_30D.slice(-RANGE_DAYS[range]).reduce<number>((s, v) => s + (v ?? 0), 0);
}
export function profitTotal(range: ReportRange) {
  if (range === "day") return DAY.grossProfit;
  return Math.round((salesTotal(range) * PROFIT_RATIO) / 10_000) * 10_000;
}
export function openDays(range: ReportRange) {
  return SALES_30D.slice(-RANGE_DAYS[range]).filter((v) => v !== null).length;
}

export function inRange(o: Order, range: ReportRange) {
  const d = o.deliveredAt ?? o.date;
  return o.status === "delivered" && d >= rangeFrom(range) && d <= TODAY;
}

export function paymentSplit(orders: Order[], range: ReportRange): Record<Method, number> {
  if (range === "day") return { cash: DAY.inCash, card: DAY.inCard, transfer: DAY.inTransfer };
  const raw: Record<Method, number> = { cash: 0, card: 0, transfer: 0 };
  for (const o of orders.filter((x) => inRange(x, range))) for (const p of o.payments) if (!p.refund && !p.void) raw[p.method] += p.amount;
  const sum = raw.cash + raw.card + raw.transfer || 1;
  const total = salesTotal(range);
  const cash = Math.round(((total * raw.cash) / sum) / 10_000) * 10_000;
  const card = Math.round(((total * raw.card) / sum) / 10_000) * 10_000;
  return { cash, card, transfer: total - cash - card };
}

export type TopRow = { productId: string; name: string; qty: number; revenue: number };
export function topProducts(orders: Order[], products: Product[], range: ReportRange, by: "qty" | "revenue", n = 5): TopRow[] {
  const map = new Map<string, TopRow>();
  for (const o of orders.filter((x) => inRange(x, range))) {
    for (const l of o.lines) {
      const pid = l.variantId.split(":")[0];
      const p = products.find((x) => x.id === pid);
      if (!p) continue;
      const qty = l.qty - (l.returnedQty ?? 0);
      const cur = map.get(pid) ?? { productId: pid, name: p.name, qty: 0, revenue: 0 };
      cur.qty += qty;
      cur.revenue += qty * l.unitPrice - l.discount;
      map.set(pid, cur);
    }
  }
  return [...map.values()].sort((a, b) => b[by] - a[by]).slice(0, n);
}

export function bySource(orders: Order[], range: ReportRange): { source: Source; count: number }[] {
  const m = new Map<Source, number>();
  for (const o of orders.filter((x) => inRange(x, range))) m.set(o.source, (m.get(o.source) ?? 0) + 1);
  return [...m.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count);
}

export function stockFigures(products: Product[]) {
  const live = products.filter((p) => !p.archived);
  return { qty: live.reduce((s, p) => s + totalStock(p), 0), valueAtCost: live.reduce((s, p) => s + Math.max(0, totalStock(p)) * p.avgCost, 0) };
}
export function debtOutstanding(orders: Order[], customerIds: string[]) {
  return customerIds.reduce((s, id) => s + customerDebt(orders, id), 0);
}
export const saleNet = (o: Order) => orderTotals(o).total - orderTotals(o).returned;
