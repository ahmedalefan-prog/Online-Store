import { addDaysIso } from "./dates";
import { prorate } from "./pricing";

export type Inst = { seq: number; amount: number; paid: number };

/** Pay the oldest unpaid installment first; overpayment of one carries to the next (FR-29). */
export function allocate<T extends Inst>(installments: T[], amount: number): { next: T[]; notes: { seq: number; amount: number; full: boolean }[]; unallocated: number } {
  let left = amount;
  const notes: { seq: number; amount: number; full: boolean }[] = [];
  const next = installments
    .slice()
    .sort((a, b) => a.seq - b.seq)
    .map((i) => {
      if (left <= 0 || i.paid >= i.amount) return i;
      const take = Math.min(left, i.amount - i.paid);
      left -= take;
      notes.push({ seq: i.seq, amount: take, full: i.paid + take >= i.amount });
      return { ...i, paid: i.paid + take };
    });
  return { next, notes, unallocated: left };
}
/** Voiding a payment takes its amount back from the NEWEST paid installments first. */
export function deallocate<T extends Inst>(installments: T[], amount: number): T[] {
  let back = amount;
  return installments
    .slice()
    .sort((a, b) => b.seq - a.seq)
    .map((i) => {
      if (back <= 0 || i.paid <= 0) return i;
      const take = Math.min(back, i.paid);
      back -= take;
      return { ...i, paid: i.paid - take };
    })
    .sort((a, b) => a.seq - b.seq);
}
/** Default plan (FR-28): N equal parts (remainder to the first ones), due +30, +60, ... days from `start`. */
export function equalPlan(remaining: number, n: number, start: string): { due: string; amount: number }[] {
  const parts = prorate(remaining, Array.from({ length: n }, () => 1));
  return parts.map((amount, i) => ({ amount, due: addDaysIso(start, 30 * (i + 1)) }));
}
