import { assertInt } from "./errors";

export type PriceLine = { qty: number; unitPrice: number; discount: number };

/** `variant.price_override ?? product.sale_price` (data-model key rule). */
export const effectivePrice = (salePrice: number, override: number | null | undefined) => override ?? salePrice;

export const lineNet = (l: PriceLine) => l.qty * l.unitPrice - l.discount;
export const subtotal = (lines: PriceLine[]) => lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
export const lineDiscounts = (lines: PriceLine[]) => lines.reduce((s, l) => s + l.discount, 0);
export function orderTotal(lines: PriceLine[], invoiceDiscount: number, deliveryFee: number): number {
  return subtotal(lines) - lineDiscounts(lines) - invoiceDiscount + deliveryFee;
}

/** Percent discount -> whole Toman, rounded once (ADR-003). */
export function percentOf(amount: number, pct: number): number {
  assertInt(amount, "amount", { min: 0 });
  return Math.round((amount * pct) / 100);
}

/** Split `amount` over `weights` so the shares are integers that sum EXACTLY to `amount` (largest remainder). */
export function prorate(amount: number, weights: number[]): number[] {
  assertInt(amount, "amount", { min: 0 });
  const total = weights.reduce((s, w) => s + w, 0);
  if (weights.length === 0) return [];
  if (total <= 0) {
    const out = weights.map(() => 0);
    out[0] = amount;
    return out;
  }
  const raw = weights.map((w) => (amount * w) / total);
  const base = raw.map(Math.floor);
  let left = amount - base.reduce((s, b) => s + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) base[order[k].i] += 1;
  return base;
}
export const prorateInvoiceDiscount = (lines: PriceLine[], invoiceDiscount: number) => prorate(invoiceDiscount, lines.map((l) => Math.max(0, lineNet(l))));
/** Extra purchase costs (shipping, insurance) spread by line value (FR-37). */
export const spreadExtraCosts = (lineValues: number[], extra: number) => prorate(extra, lineValues);

/** What a line really cost the customer: its net minus its share of the invoice discount. */
export function netAfterInvoiceDiscount(lines: PriceLine[], invoiceDiscount: number): number[] {
  const shares = prorateInvoiceDiscount(lines, invoiceDiscount);
  return lines.map((l, i) => lineNet(l) - shares[i]);
}
/**
 * Refund for returning `qty` units of a line after `alreadyReturned` units (FR-33). Cumulative rounding makes
 * the refunds of all units add up to the line's net exactly, whatever order they are returned in.
 */
export function returnRefund(netAfterDiscount: number, sold: number, alreadyReturned: number, qty: number): number {
  const cum = (n: number) => Math.round((netAfterDiscount * n) / sold);
  return cum(alreadyReturned + qty) - cum(alreadyReturned);
}
