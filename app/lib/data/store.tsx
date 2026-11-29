"use client";
// In-memory store. Phase 5 replaces the body of this file (and the fixtures import) with real on-device storage;
// screens only use the hooks and actions exported from lib/data/*.
import { useSyncExternalStore, type ReactNode } from "react";
import { CUSTOMERS, SUPPLIERS } from "../fixtures/customers";
import { EXPENSES } from "../fixtures/expenses";
import { PURCHASES } from "../fixtures/purchases";
import { NEXT_ORDER_NUMBER, ORDERS } from "../fixtures/orders";
import { CATEGORIES, PRODUCTS } from "../fixtures/products";
import { DAY, SHOP } from "../fixtures/shop";
import { TODAY } from "../jalali";
import type {
  AdjustReason, Category, ClosedDay, Customer, Expense, Installment, Method, Movement, Order, OrderLine, Payment, Product, Purchase, PurchaseLine, ReturnRecord, Source, Supplier, Variant,
} from "../types";
import { allocate, orderTotals } from "./orders";

export type NewOrderInput = {
  customerId: string | null;
  source: Source;
  lines: OrderLine[];
  invoiceDiscount: number;
  deliveryFee: number;
  notes?: string;
  quick?: boolean;
  payments?: { method: Method; amount: number }[];
};

type State = {
  orders: Order[];
  customers: Customer[];
  products: Product[];
  expenses: Expense[];
  closes: ClosedDay[];
  nextNumber: number;
  lastBackup: string;
  dayClosedAt: string | null;
  lastPurchase: PurchaseLine[];
  categories: Category[];
  suppliers: Supplier[];
  purchases: Purchase[];
  /** Stock adjustments entered by the owner (the other movements are derived from orders and purchases). */
  adjustments: Movement[];
  nextPurchase: number;
};

const initial = (): State => ({
  orders: ORDERS.map((o) => ({ ...o })),
  customers: CUSTOMERS.map((c) => ({ ...c })),
  products: PRODUCTS.map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v })) })),
  expenses: EXPENSES.map((e) => ({ ...e })),
  closes: DAY.pastCloses.map((c) => ({ ...c })),
  nextNumber: NEXT_ORDER_NUMBER,
  lastBackup: SHOP.lastBackup,
  dayClosedAt: null,
  lastPurchase: [],
  categories: CATEGORIES.map((c) => ({ ...c, sizes: [...c.sizes] })),
  suppliers: SUPPLIERS.map((x) => ({ ...x })),
  purchases: PURCHASES.map((x) => ({ ...x })),
  adjustments: [],
  nextPurchase: 5,
});

function mapVariants(products: Product[], fn: (v: Variant) => Variant | null): Product[] {
  return products.map((p) => {
    let changed = false;
    const variants = p.variants.map((v) => {
      const nv = fn(v);
      if (nv && nv !== v) changed = true;
      return nv ?? v;
    });
    return changed ? { ...p, variants } : p;
  });
}
function adjust(products: Product[], deltas: { variantId: string; onHand?: number; reserved?: number }[]): Product[] {
  const map = new Map<string, { onHand: number; reserved: number }>();
  for (const d of deltas) {
    const cur = map.get(d.variantId) ?? { onHand: 0, reserved: 0 };
    map.set(d.variantId, { onHand: cur.onHand + (d.onHand ?? 0), reserved: cur.reserved + (d.reserved ?? 0) });
  }
  return mapVariants(products, (v) => {
    const d = map.get(v.id);
    return d ? { ...v, onHand: v.onHand + d.onHand, reserved: Math.max(0, v.reserved + d.reserved) } : v;
  });
}

// A tiny external store: updaters run synchronously, so actions can return the new order number etc.
let state: State = initial();
const listeners = new Set<() => void>();
function setS(fn: (s: State) => State) {
  state = fn(state);
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => state;
function patchOrder(number: number, fn: (o: Order) => Order) {
  setS((st) => ({ ...st, orders: st.orders.map((o) => (o.number === number ? fn(o) : o)) }));
}

const actions = {
      reset: () => setS(() => initial()),
      createOrder(input: NewOrderInput): number {
        let number = 0;
        setS((st) => {
          number = st.nextNumber;
          const payments: Payment[] = (input.payments ?? []).filter((p) => p.amount > 0).map((p, i) => ({ id: `pay-${number}-${i}`, date: TODAY, method: p.method, amount: p.amount }));
          const order: Order = {
            number, date: TODAY, customerId: input.customerId, source: input.source, quick: input.quick,
            status: input.quick ? "delivered" : "new", deliveredAt: input.quick ? TODAY : undefined,
            lines: input.lines, invoiceDiscount: input.invoiceDiscount, deliveryFee: input.deliveryFee, notes: input.notes,
            payments, installments: [], returns: [],
          };
          const deltas = input.lines.map((l) => (input.quick ? { variantId: l.variantId, onHand: -l.qty } : { variantId: l.variantId, reserved: l.qty }));
          return { ...st, nextNumber: st.nextNumber + 1, orders: [order, ...st.orders], products: adjust(st.products, deltas) };
        });
        return number;
      },
      updateOrder(number: number, patch: Partial<Order>) {
        setS((st) => {
          const old = st.orders.find((o) => o.number === number);
          if (!old) return st;
          let products = st.products;
          if (patch.lines && old.status === "new") {
            products = adjust(products, [
              ...old.lines.map((l) => ({ variantId: l.variantId, reserved: -l.qty })),
              ...patch.lines.map((l) => ({ variantId: l.variantId, reserved: l.qty })),
            ]);
          }
          return { ...st, products, orders: st.orders.map((o) => (o.number === number ? { ...o, ...patch } : o)) };
        });
      },
      deliverOrder(number: number) {
        setS((st) => {
          const o = st.orders.find((x) => x.number === number);
          if (!o || o.status !== "new") return st;
          const deltas = o.lines.map((l) => ({ variantId: l.variantId, onHand: -l.qty, reserved: -l.qty }));
          return {
            ...st,
            products: adjust(st.products, deltas),
            orders: st.orders.map((x) => (x.number === number ? { ...x, status: "delivered", deliveredAt: TODAY } : x)),
          };
        });
      },
      cancelOrder(number: number, reason: string, refundTo: "refund" | "credit" | null) {
        setS((st) => {
          const o = st.orders.find((x) => x.number === number);
          if (!o || o.status !== "new") return st;
          const t = orderTotals(o);
          const customers = refundTo === "credit" && o.customerId
            ? st.customers.map((c) => (c.id === o.customerId ? { ...c, credit: c.credit + t.paid } : c))
            : st.customers;
          const payments: Payment[] = refundTo === "refund" && t.paid > 0
            ? [...o.payments, { id: `pay-${number}-refund`, date: TODAY, method: "cash", amount: t.paid, refund: true, note: "بازپرداخت پس از لغو" }]
            : o.payments;
          return {
            ...st, customers,
            products: adjust(st.products, o.lines.map((l) => ({ variantId: l.variantId, reserved: -l.qty }))),
            orders: st.orders.map((x) => (x.number === number ? { ...x, status: "cancelled", cancelReason: reason, payments } : x)),
          };
        });
      },
      recordPayment(number: number, p: { amount: number; method: Method; ref?: string; date: string; note?: string }) {
        const result: { notes: { n: number; of: number; amount: number; full: boolean }[]; remaining: number } = { notes: [], remaining: 0 };
        setS((st) => {
          const o = st.orders.find((x) => x.number === number);
          if (!o) return st;
          const pay: Payment = { id: `pay-${number}-${o.payments.length + 1}-${p.amount}`, date: p.date, method: p.method, amount: p.amount, ref: p.ref, note: p.note };
          const al = allocate(o.installments, p.amount);
          result.notes = al.notes;
          const next: Order = { ...o, payments: [...o.payments, pay], installments: al.next };
          result.remaining = orderTotals(next).remaining;
          return { ...st, orders: st.orders.map((x) => (x.number === number ? next : x)) };
        });
        return result;
      },
      voidPayment(number: number, paymentId: string, reason: string) {
        patchOrder(number, (o) => {
          const p = o.payments.find((x) => x.id === paymentId);
          if (!p || p.void) return o;
          let back = p.amount;
          const installments = o.installments.slice().sort((a, b) => b.n - a.n).map((i) => {
            if (back <= 0 || i.paid <= 0) return i;
            const take = Math.min(back, i.paid);
            back -= take;
            return { ...i, paid: i.paid - take };
          }).sort((a, b) => a.n - b.n);
          return { ...o, installments, payments: o.payments.map((x) => (x.id === paymentId ? { ...x, void: { reason, date: TODAY } } : x)) };
        });
      },
      setInstallments(number: number, installments: Installment[]) {
        patchOrder(number, (o) => ({ ...o, installments }));
      },
      recordReturn(number: number, rec: ReturnRecord, addLines: OrderLine[], diffPayment: Payment | null) {
        setS((st) => {
          const o = st.orders.find((x) => x.number === number);
          if (!o) return st;
          const lines = o.lines.map((l) => {
            const r = rec.lines.find((x) => x.variantId === l.variantId);
            return r ? { ...l, returnedQty: (l.returnedQty ?? 0) + r.qty } : l;
          });
          const payments = [...o.payments];
          if (rec.kind === "return" && rec.refundMethod !== "credit" && rec.amount > 0) {
            payments.push({ id: `pay-${number}-ret${o.returns.length + 1}`, date: TODAY, method: rec.refundMethod, amount: rec.amount, refund: true, note: "مرجوعی" });
          }
          if (diffPayment) payments.push(diffPayment);
          const customers = rec.refundMethod === "credit" && o.customerId
            ? st.customers.map((c) => (c.id === o.customerId ? { ...c, credit: c.credit + rec.amount } : c))
            : st.customers;
          const products = adjust(st.products, [
            ...rec.lines.filter((r) => r.restock).map((r) => ({ variantId: r.variantId, onHand: r.qty })),
            ...addLines.map((l) => ({ variantId: l.variantId, onHand: -l.qty })),
          ]);
          return {
            ...st, customers, products,
            orders: st.orders.map((x) => (x.number === number ? { ...o, lines: [...lines, ...addLines], payments, returns: [...o.returns, rec] } : x)),
          };
        });
      },
      addCustomer(name: string, phone?: string): Customer {
        let c!: Customer;
        setS((st) => {
          c = { id: `c-${String(st.customers.length + 1).padStart(3, "0")}`, name, phone, credit: 0, reminders: [] };
          return { ...st, customers: [c, ...st.customers] };
        });
        return c;
      },
      updateCustomer(id: string, patch: Partial<Customer>) {
        setS((st) => ({ ...st, customers: st.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
      },
      markReminder(customerId: string) {
        setS((st) => ({ ...st, customers: st.customers.map((c) => (c.id === customerId ? { ...c, reminders: [...c.reminders, TODAY] } : c)) }));
      },
      saveProduct(p: Product) {
        setS((st) => ({ ...st, products: st.products.some((x) => x.id === p.id) ? st.products.map((x) => (x.id === p.id ? p : x)) : [p, ...st.products] }));
      },
      archiveProduct(id: string, archived: boolean) {
        setS((st) => ({ ...st, products: st.products.map((p) => (p.id === id ? { ...p, archived } : p)) }));
      },
      receivePurchase(lines: PurchaseLine[], extra: number, meta?: { supplierId: string; method: Method; extraNote?: string }): string {
        let purchaseId = "";
        setS((st) => {
          purchaseId = `pu-${String(st.nextPurchase).padStart(3, "0")}`;
          const totalBase = lines.reduce((a, l) => a + l.qty * l.unitCost, 0) || 1;
          const byProduct = new Map<string, { qty: number; cost: number }>();
          for (const l of lines) {
            const pid = l.variantId.split(":")[0];
            const share = extra * ((l.qty * l.unitCost) / totalBase);
            const cur = byProduct.get(pid) ?? { qty: 0, cost: 0 };
            byProduct.set(pid, { qty: cur.qty + l.qty, cost: cur.cost + l.qty * l.unitCost + share });
          }
          const products = adjust(st.products, lines.map((l) => ({ variantId: l.variantId, onHand: l.qty }))).map((p) => {
            const add = byProduct.get(p.id);
            if (!add) return p;
            const before = p.variants.reduce((a, v) => a + Math.max(0, v.onHand), 0) - add.qty;
            const avg = Math.round((Math.max(0, before) * p.avgCost + add.cost) / (Math.max(0, before) + add.qty) / 10_000) * 10_000;
            return { ...p, avgCost: avg };
          });
          const purchase: Purchase | null = meta ? { id: purchaseId, supplierId: meta.supplierId, date: TODAY, lines, extra, extraNote: meta.extraNote, method: meta.method } : null;
          return { ...st, products, lastPurchase: lines, nextPurchase: st.nextPurchase + 1, purchases: purchase ? [purchase, ...st.purchases] : st.purchases };
        });
        return purchaseId;
      },
      saveCategory(c: Category) {
        setS((st) => ({ ...st, categories: st.categories.some((x) => x.id === c.id) ? st.categories.map((x) => (x.id === c.id ? c : x)) : [...st.categories, c] }));
      },
      saveSupplier(sup: Supplier) {
        setS((st) => ({ ...st, suppliers: st.suppliers.some((x) => x.id === sup.id) ? st.suppliers.map((x) => (x.id === sup.id ? sup : x)) : [sup, ...st.suppliers] }));
      },
      /** Counted quantity or +/- change with a required reason. `delta` is the change of on-hand stock. */
      adjustStock(variantId: string, delta: number, reason: AdjustReason, note?: string) {
        setS((st) => ({
          ...st,
          products: adjust(st.products, [{ variantId, onHand: delta }]),
          adjustments: [{ id: `adj-${st.adjustments.length + 1}`, date: TODAY, variantId, type: "adjust", qty: delta, refType: "adjustment", refId: st.adjustments.length + 1, reason: note ? `${reason}|${note}` : reason }, ...st.adjustments],
        }));
      },
      /** Excel import (mock): adds the valid rows as products with their variants. */
      importProducts(items: Product[]) {
        setS((st) => ({ ...st, products: [...items, ...st.products] }));
      },
      addExpense(e: Omit<Expense, "id">) {
        setS((st) => ({ ...st, expenses: [{ ...e, id: `e-${st.expenses.length + 1}-${e.amount}` }, ...st.expenses] }));
      },
      voidExpense(id: string, reason: string) {
        setS((st) => ({ ...st, expenses: st.expenses.map((e) => (e.id === id ? { ...e, void: reason } : e)) }));
      },
      closeDay(counted: number, note: string) {
        setS((st) => ({ ...st, dayClosedAt: DAY.closedAt, closes: [{ date: TODAY, expected: DAY.expectedCash, counted, note }, ...st.closes] }));
      },
      backupDone() {
        setS((st) => ({ ...st, lastBackup: TODAY }));
      },
};
export type Actions = typeof actions;

/** Kept so the app shell does not change when Phase 5 swaps in real storage that needs a provider. */
export function DataProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
/** Plain copy of everything in the store, for the backup file. */
export const snapshotData = (): State => JSON.parse(JSON.stringify(state)) as State;
export const useData = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
export const useActions = () => actions;
export const useCategories = (): Category[] => useData().categories;
export const useSuppliers = (): Supplier[] => useData().suppliers;
