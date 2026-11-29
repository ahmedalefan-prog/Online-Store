import type { Customer, Installment, Order, PayStatus } from "../types";
import { diffDays, TODAY } from "../jalali";

export function orderTotals(o: Order) {
  const subtotal = o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const lineDiscount = o.lines.reduce((s, l) => s + l.discount, 0);
  const total = subtotal - lineDiscount - o.invoiceDiscount + o.deliveryFee;
  const returned = o.returns.reduce((s, r) => s + r.amount, 0);
  const paidGross = o.payments.filter((p) => !p.refund && !p.void).reduce((s, p) => s + p.amount, 0);
  const refunded = o.payments.filter((p) => p.refund && !p.void).reduce((s, p) => s + p.amount, 0);
  const paid = paidGross - refunded;
  const remaining = o.status === "cancelled" ? 0 : Math.max(0, total - returned - paid);
  return { subtotal, lineDiscount, total, returned, paid, remaining };
}

export function payStatus(o: Order): PayStatus | null {
  if (o.status === "cancelled") return null;
  const t = orderTotals(o);
  const due = t.total - t.returned;
  if (t.paid >= due) return "paid";
  if (t.paid <= 0) return "unpaid";
  return "partial";
}

export type DueRow = Installment & { orderNumber: number; customerId: string | null; days: number };

/** days < 0 = overdue by that many days, 0 = due today, > 0 = in the future. */
export function dueRows(orders: Order[]): DueRow[] {
  const rows: DueRow[] = [];
  for (const o of orders) {
    if (o.status !== "delivered") continue;
    for (const i of o.installments) {
      if (i.paid >= i.amount) continue;
      rows.push({ ...i, orderNumber: o.number, customerId: o.customerId, days: diffDays(i.due, TODAY) });
    }
  }
  return rows.sort((a, b) => a.days - b.days);
}

export function customerDebt(orders: Order[], customerId: string): number {
  return orders.filter((o) => o.customerId === customerId && o.status === "delivered").reduce((s, o) => s + orderTotals(o).remaining, 0);
}

export function customerView(orders: Order[], c: Customer) {
  const mine = orders.filter((o) => o.customerId === c.id).sort((a, b) => b.number - a.number);
  const debt = customerDebt(orders, c.id);
  const installments = dueRows(mine).filter((r) => r.customerId === c.id);
  const payments = mine.flatMap((o) => o.payments.filter((p) => !p.refund && !p.void).map((p) => ({ ...p, orderNumber: o.number })));
  payments.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { orders: mine, debt, installments, payments };
}

/** Pay oldest installments first. Returns the new list and notes about what was covered. */
export function allocate(installments: Installment[], amount: number) {
  let left = amount;
  const notes: { n: number; of: number; amount: number; full: boolean }[] = [];
  const next = installments
    .slice()
    .sort((a, b) => a.n - b.n)
    .map((i) => {
      if (left <= 0 || i.paid >= i.amount) return i;
      const take = Math.min(left, i.amount - i.paid);
      left -= take;
      notes.push({ n: i.n, of: i.of, amount: take, full: i.paid + take >= i.amount });
      return { ...i, paid: i.paid + take };
    });
  return { next, notes };
}
