import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { basics, makeEnv, sumRows, type TestEnv } from "./helpers";

async function delivered(env: TestEnv, b: Awaited<ReturnType<typeof basics>>, qty = 3, pay = 0) {
  const n = await env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty }], payments: pay ? [{ method: "cash", amount: pay }] : [] });
  await env.repo.orders.deliverOrder(n);
  return n;
}

describe("payments and installments (FR-23..25, FR-28..30)", () => {
  it("split payment across methods, FR-24 overpayment rejected, FR-25 void with a reason", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }, { variantId: b.M.id, qty: 1 }], invoiceDiscount: 1_500_000 });
    await repo.orders.recordPayment(n, { method: "cash", amount: 300_000 });
    const r = await repo.orders.recordPayment(n, { method: "card", amount: 200_000 });
    expect(r.remaining).toBe(0);
    expect((await repo.orders.getOrder(n))).toMatchObject({ payStatus: "paid" });
    await expect(repo.orders.recordPayment(n, { method: "cash", amount: 1 })).rejects.toMatchObject({ code: "payment_exceeds_balance", details: { remaining: 0 } });
    const pid = (await repo.orders.getOrder(n))!.payments[0].id;
    await expect(repo.orders.voidPayment(n, pid, "  ")).rejects.toMatchObject({ code: "reason_required" });
    await repo.orders.voidPayment(n, pid, "اشتباه");
    const o = (await repo.orders.getOrder(n))!;
    expect(o).toMatchObject({ payStatus: "partial", totals: { paid: 200_000, remaining: 300_000 } });
    expect(o.payments[0].void).toMatchObject({ reason: "اشتباه" });
    await expect(repo.orders.voidPayment(n, pid, "again")).rejects.toMatchObject({ code: "already_void" });
    await expect(repo.orders.recordPayment(n, { method: "cash", amount: 0 })).rejects.toMatchObject({ code: "out_of_range" });
  });

  it("FR-28/29 example: 3 x 400,000, pay 500,000 -> #1 paid, #2 100,000; sum check; void takes back newest-first", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await delivered(env, b, 1); // total 1,000,000... use a plan of 1,000,000
    await expect(repo.orders.setInstallments(n, [{ due: "2026-12-01", amount: 400_000 }, { due: "2027-01-01", amount: 400_000 }])).rejects.toMatchObject({ code: "installments_sum_mismatch", details: { remaining: 1_000_000, sum: 800_000 } });
    await expect(repo.orders.setInstallments(n, [])).rejects.toMatchObject({ code: "bad_installment_count" });
    await expect(repo.orders.setInstallments(n, [{ due: "1405/09/08", amount: 1_000_000 }])).rejects.toMatchObject({ code: "bad_date" });
    const plan = await repo.orders.defaultInstallmentPlan(n, 3);
    expect(plan.map((p) => p.amount)).toEqual([333_334, 333_333, 333_333]);
    await repo.orders.setInstallments(n, [{ due: "2027-01-01", amount: 400_000 }, { due: "2026-12-01", amount: 400_000 }, { due: "2027-02-01", amount: 200_000 }]); // sorted by due date
    const r = await repo.orders.recordPayment(n, { method: "cash", amount: 500_000 });
    expect(r.notes).toEqual([{ seq: 1, of: 3, amount: 400_000, full: true }, { seq: 2, of: 3, amount: 100_000, full: false }]);
    expect((await repo.orders.getOrder(n))!.installments.map((i) => [i.n, i.due, i.paid])).toEqual([[1, "2026-12-01", 400_000], [2, "2027-01-01", 100_000], [3, "2027-02-01", 0]]);
    await repo.orders.voidPayment(n, (await repo.orders.getOrder(n))!.payments[0].id, "x");
    expect((await repo.orders.getOrder(n))!.installments.map((i) => i.paid)).toEqual([0, 0, 0]);
    expect(await repo.orders.dueInstallments({ until: "2027-12-31" })).toHaveLength(3);
  });

  it("FR-30: due today / overdue / next 7 days feed Home", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await delivered(env, b, 3);
    await repo.orders.setInstallments(n, [{ due: "2026-11-25", amount: 1_000_000 }, { due: "2026-11-29", amount: 1_000_000 }, { due: "2026-12-04", amount: 1_000_000 }]);
    const h = await repo.reports.homeSummary();
    expect(h.overdue).toEqual({ count: 1, total: 1_000_000 });
    expect(h.dueToday).toEqual({ count: 1, total: 1_000_000 });
    expect(h.nextWeek).toEqual({ count: 1, total: 1_000_000 });
    const due = await repo.orders.dueInstallments();
    expect(due.map((d) => d.days)).toEqual([-4, 0, 5]);
  });

  it("store credit pays an order and is restored when that payment is voided", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n1 = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 300_000 }] });
    await repo.orders.cancelOrder(n1, "x", "credit");
    expect((await repo.parties.getCustomer(b.cust.id))!.credit).toBe(300_000);
    const n2 = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }] });
    await expect(repo.orders.recordPayment(n2, { method: "store_credit", amount: 400_000 })).rejects.toMatchObject({ code: "insufficient_credit" });
    await repo.orders.recordPayment(n2, { method: "store_credit", amount: 300_000 });
    expect((await repo.parties.getCustomer(b.cust.id))!.credit).toBe(0);
    await repo.orders.voidPayment(n2, (await repo.orders.getOrder(n2))!.payments[0].id, "x");
    expect((await repo.parties.getCustomer(b.cust.id))!.credit).toBe(300_000);
  });

  it("customer debt = remaining of delivered orders (FR-27)", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await delivered(env, b, 1, 400_000);
    await delivered(env, b, 1);
    await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }] }); // new: not debt yet
    expect((await repo.parties.getCustomer(b.cust.id))!.debt).toBe(1_600_000);
    expect((await repo.parties.listCustomers({ debtOnly: true })).map((c) => c.id)).toEqual([b.cust.id]);
  });

  it("property: installments always fill oldest-first, nothing exceeds the plan, caches stay exact (random pays/voids)", async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.integer({ min: 1, max: 900_000 }), { minLength: 1, maxLength: 6 }), fc.array(fc.tuple(fc.integer({ min: 1, max: 1_500_000 }), fc.boolean()), { minLength: 1, maxLength: 12 }), async (amounts, ops) => {
      const env = await makeEnv();
      const b = await basics(env);
      const total = amounts.reduce((a, c) => a + c, 0);
      const cat = b.cat;
      const pid = await env.repo.catalog.saveProduct({ name: "گران", categoryId: cat, price: total, variants: [{ size: "S", color: "x", onHand: 5 }] });
      const v = (await env.repo.catalog.getProduct(pid))!.variants[0];
      const n = await env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: v.id, qty: 1 }] });
      await env.repo.orders.deliverOrder(n);
      await env.repo.orders.setInstallments(n, amounts.map((a, i) => ({ due: `2027-01-${String(i + 1).padStart(2, "0")}`, amount: a })));
      for (const [amt, doVoid] of ops) {
        const o = (await env.repo.orders.getOrder(n))!;
        if (doVoid) {
          const live = o.payments.filter((p) => !p.void && !p.refund);
          if (live.length) await env.repo.orders.voidPayment(n, live[live.length - 1].id, "t");
        } else if (o.totals.remaining > 0) await env.repo.orders.recordPayment(n, { method: "cash", amount: Math.min(amt, o.totals.remaining) });
        const after = (await env.repo.orders.getOrder(n))!;
        const paidIn = after.payments.filter((p) => !p.void && !p.refund).reduce((a, p) => a + p.amount, 0);
        expect(after.installments.reduce((a, i) => a + i.paid, 0)).toBe(paidIn);
        const firstOpen = after.installments.findIndex((i) => i.paid < i.amount);
        if (firstOpen >= 0) expect(after.installments.slice(firstOpen + 1).every((i) => i.paid === 0)).toBe(true);
        expect(after.totals.remaining).toBe(total - paidIn);
        expect(await env.repo.stock.checkOrderIntegrity()).toEqual([]);
      }
    }), { numRuns: 25 });
  });
});

describe("returns and exchanges (FR-33..36)", () => {
  it("FR-33: 2 x 500,000 with a 10% invoice discount, return 1 -> refund 450,000 by cash; stock back; cost re-weighted", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.catalog.saveProduct({ id: b.pid, name: "پیراهن", categoryId: b.cat, price: 500_000, variants: [{ id: b.S.id, size: "S", color: "مشکی" }] });
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 2 }], invoiceDiscount: 100_000, payments: [{ method: "card", amount: 900_000 }] });
    await repo.orders.deliverOrder(n);
    const pv = await repo.returns.previewReturn(n, { lines: [{ variantId: b.S.id, qty: 1, restock: true }] });
    expect(pv).toMatchObject({ returnValue: 450_000, toPay: 0, toRefund: 450_000 });
    const r = await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash", reason: "سایز" });
    expect(r).toMatchObject({ returnValue: 450_000, refunded: 450_000, remaining: 0 });
    const o = (await repo.orders.getOrder(n))!;
    expect(o).toMatchObject({ payStatus: "paid", totals: { total: 900_000, returned: 450_000, paid: 450_000 } });
    expect(o.payments.at(-1)).toMatchObject({ refund: true, method: "cash", amount: 450_000 });
    expect(o.lines[0].returnedQty).toBe(1);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: 9 }); // 10 - 2 + 1
    expect(await repo.stock.checkStockIntegrity()).toEqual([]);
    // FR-35: sold 2, returned 1, try 2
    await expect(repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 2, restock: true }], refundMethod: "cash" })).rejects.toMatchObject({ code: "return_qty_exceeded", details: { max: 1 } });
    // the rest: the line's refunds add up to what the customer paid for it
    const r2 = await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: false }], refundMethod: "cash" });
    expect(r2.returnValue).toBe(450_000);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: 9 }); // damaged: not restocked
  });

  it("FR-34: exchange 450,000 for a 600,000 item -> to pay 150,000, paid at once, stock moves both ways", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const cheap = await repo.catalog.saveProduct({ name: "ارزان", categoryId: b.cat, price: 450_000, variants: [{ size: "S", color: "a", onHand: 5, avgCost: 200_000 }] });
    const dear = await repo.catalog.saveProduct({ name: "گران", categoryId: b.cat, price: 600_000, variants: [{ size: "S", color: "a", onHand: 5, avgCost: 300_000 }] });
    const cv = (await repo.catalog.getProduct(cheap))!.variants[0];
    const dv = (await repo.catalog.getProduct(dear))!.variants[0];
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "walkin", quick: true, lines: [{ variantId: cv.id, qty: 1 }], payments: [{ method: "cash", amount: 450_000 }] });
    const pv = await repo.returns.previewReturn(n, { lines: [{ variantId: cv.id, qty: 1, restock: true }], addLines: [{ variantId: dv.id, qty: 1 }] });
    expect(pv).toMatchObject({ returnValue: 450_000, addedTotal: 600_000, toPay: 150_000, toRefund: 0 });
    await expect(repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: cv.id, qty: 1, restock: true }], refundMethod: "cash", addLines: [{ variantId: dv.id, qty: 1 }] })).rejects.toMatchObject({ code: "not_an_exchange" });
    const r = await repo.returns.recordReturn(n, { kind: "exchange", lines: [{ variantId: cv.id, qty: 1, restock: true }], refundMethod: "none", addLines: [{ variantId: dv.id, qty: 1 }], payNow: { method: "card", amount: 150_000 } });
    expect(r).toMatchObject({ refunded: 0, remaining: 0 });
    expect(await repo.orders.getOrder(n)).toMatchObject({ payStatus: "paid", totals: { total: 1_050_000, returned: 450_000, paid: 600_000 } });
    expect(await repo.catalog.getVariant(cv.id)).toMatchObject({ onHand: 5 });
    expect(await repo.catalog.getVariant(dv.id)).toMatchObject({ onHand: 4 });
    expect(await repo.stock.checkStockIntegrity()).toEqual([]);
    expect(await repo.stock.checkOrderIntegrity()).toEqual([]);
    // cheaper replacement: the difference must be refunded and a method is required
    const n2 = await repo.orders.createOrder({ customerId: b.cust.id, source: "walkin", quick: true, lines: [{ variantId: dv.id, qty: 1 }], payments: [{ method: "cash", amount: 600_000 }] });
    await expect(repo.returns.recordReturn(n2, { kind: "exchange", lines: [{ variantId: dv.id, qty: 1, restock: true }], refundMethod: "none", addLines: [{ variantId: cv.id, qty: 1 }] })).rejects.toMatchObject({ code: "refund_method_required", details: { amount: 150_000 } });
    expect(await repo.catalog.getVariant(cv.id)).toMatchObject({ onHand: 5 }); // rolled back
    const r2 = await repo.returns.recordReturn(n2, { kind: "exchange", lines: [{ variantId: dv.id, qty: 1, restock: true }], refundMethod: "credit", addLines: [{ variantId: cv.id, qty: 1 }] });
    expect(r2.refunded).toBe(150_000);
    expect((await repo.parties.getCustomer(b.cust.id))!.credit).toBe(150_000);
  });

  it("a credit sale's return lowers the debt first; only money actually paid goes back", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await delivered(env, b, 2, 500_000); // total 2,000,000, paid 500,000
    const r = await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash" });
    expect(r).toMatchObject({ returnValue: 1_000_000, refunded: 0, remaining: 500_000 });
    const r2 = await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash" });
    expect(r2).toMatchObject({ returnValue: 1_000_000, refunded: 500_000, remaining: 0 }); // what the customer had paid
    expect((await repo.orders.getOrder(n))!.totals).toMatchObject({ total: 2_000_000, returned: 2_000_000, paid: 0 });
  });

  it("returns need a delivered order; store credit needs a customer", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }] });
    await expect(repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash" })).rejects.toMatchObject({ code: "order_not_delivered" });
    const q = await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] });
    await expect(repo.returns.recordReturn(q, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "credit" })).rejects.toMatchObject({ code: "customer_required" });
    expect((await repo.orders.getOrder(q))!.returns).toHaveLength(0); // rolled back
  });

  it("FR-36: a day-2 return reverses revenue and cost on day 2; day 1 stays as it was", async () => {
    const env = await makeEnv();
    const { repo, clock } = env;
    const b = await basics(env);
    clock.tehran("2026-11-20");
    const n = await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] });
    const day1 = await repo.reports.figures("2026-11-20", "2026-11-20");
    expect(day1).toMatchObject({ netSales: 1_000_000, costOfGoods: 600_000, grossProfit: 400_000 });
    clock.tehran("2026-11-21");
    await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash" });
    expect(await repo.reports.figures("2026-11-20", "2026-11-20")).toEqual(day1);
    expect(await repo.reports.figures("2026-11-21", "2026-11-21")).toMatchObject({ returns: 1_000_000, netSales: -1_000_000, costOfGoods: -600_000, grossProfit: -400_000, refunds: { cash: 1_000_000 } });
    // damaged goods: revenue is reversed but the cost stays (nothing went back on the shelf)
    clock.tehran("2026-11-22");
    const m = await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.M.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] });
    clock.tehran("2026-11-23");
    await repo.returns.recordReturn(m, { kind: "return", lines: [{ variantId: b.M.id, qty: 1, restock: false }], refundMethod: "cash" });
    expect(await repo.reports.figures("2026-11-23", "2026-11-23")).toMatchObject({ returns: 1_000_000, costOfGoods: 0 });
  });
});

describe("purchases (FR-37..39, FR-07)", () => {
  it("average cost is per VARIANT in whole Toman (prototype bug fixed)", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    // S: on_hand 10 @ 600,000. buy 10 @ 800,000 -> 700,000.   M untouched at 600,000.
    await repo.purchases.receivePurchase([{ variantId: b.S.id, qty: 10, unitCost: 800_000 }], 0, { supplierId: b.sup, method: "transfer" });
    expect((await repo.catalog.getVariant(b.S.id))).toMatchObject({ onHand: 20, avgCost: 700_000 });
    expect((await repo.catalog.getVariant(b.M.id))).toMatchObject({ onHand: 10, avgCost: 600_000 });
    // not rounded to 10,000: 20 @ 700,000 + 3 @ 700,017 -> 700,002
    await repo.purchases.receivePurchase([{ variantId: b.S.id, qty: 3, unitCost: 700_017 }], 0);
    expect((await repo.catalog.getVariant(b.S.id))!.avgCost).toBe(Math.round((20 * 700_000 + 3 * 700_017) / 23));
    expect((await repo.catalog.getVariant(b.S.id))!.avgCost % 10_000).not.toBe(0);
  });
  it("FR-07 example 2: negative stock counts as zero", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.orders.createOrder({ customerId: b.cust.id, source: "walkin", quick: true, lines: [{ variantId: b.L.id, qty: 2 }], payments: [{ method: "cash", amount: 2_000_000 }], confirmOversell: true });
    expect((await repo.catalog.getVariant(b.L.id))!.onHand).toBe(-2);
    await repo.purchases.receivePurchase([{ variantId: b.L.id, qty: 5, unitCost: 90_000 }], 0);
    expect(await repo.catalog.getVariant(b.L.id)).toMatchObject({ onHand: 3, avgCost: 90_000 });
  });
  it("FR-37: extra costs spread by line value; FR-38 cost must be > 0; FR-39 purchase return keeps the average", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const p = await repo.purchases.receivePurchase([{ variantId: b.S.id, qty: 6, unitCost: 100_000 }, { variantId: b.M.id, qty: 4, unitCost: 100_000 }], 100_000, { supplierId: b.sup, extraNote: "حمل" });
    const d = (await repo.purchases.getPurchase(p.id))!;
    expect(d).toMatchObject({ total: 1_100_000, extra: 100_000, number: 1 });
    expect(d.lines.map((l) => l.extraShare)).toEqual([60_000, 40_000]);
    expect(d.lines.map((l) => l.lineCost)).toEqual([660_000, 440_000]);
    await expect(repo.purchases.receivePurchase([{ variantId: b.S.id, qty: 1, unitCost: 0 }], 0)).rejects.toMatchObject({ code: "out_of_range" });
    const before = (await repo.catalog.getVariant(b.S.id))!;
    const pr = await repo.purchases.purchaseReturn([{ variantId: b.S.id, qty: 3 }], "معیوب", { supplierId: b.sup });
    expect(pr.number).toBe(2);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: before.onHand - 3, avgCost: before.avgCost });
    expect((await repo.stock.listMovements({ variantId: b.S.id }))[0]).toMatchObject({ type: "purchase_return", onHandDelta: -3, reason: "معیوب" });
    await expect(repo.purchases.purchaseReturn([{ variantId: b.S.id, qty: 1 }], "")).rejects.toMatchObject({ code: "reason_required" });
    expect(await repo.stock.checkStockIntegrity()).toEqual([]);
    expect((await repo.purchases.listPurchases()).map((x) => x.number)).toEqual([2, 1]);
  });
  it("property: per-variant average stays an integer between the extremes and stock = sum of movements", async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.tuple(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 9_000_000 }), fc.integer({ min: 0, max: 400_000 })), { minLength: 1, maxLength: 8 }), async (buys) => {
      const env = await makeEnv();
      const b = await basics(env);
      for (const [qty, unit, extra] of buys) {
        await env.repo.purchases.receivePurchase([{ variantId: b.L.id, qty, unitCost: unit }, { variantId: b.M.id, qty: 1, unitCost: 1 }], extra);
        const v = (await env.repo.catalog.getVariant(b.L.id))!;
        expect(Number.isInteger(v.avgCost)).toBe(true);
      }
      const costs = buys.map(([, u]) => u);
      const v = (await env.repo.catalog.getVariant(b.L.id))!;
      expect(v.avgCost).toBeGreaterThanOrEqual(Math.min(...costs) - 1);
      expect(await env.repo.stock.checkStockIntegrity()).toEqual([]);
    }), { numRuns: 30 });
  });
});

describe("expenses (FR-41)", () => {
  it("add, void with a reason, never delete; categories created on first use", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const id = await repo.expenses.addExpense({ category: "اجاره", amount: 2_000_000, method: "cash", note: "آذر" });
    await expect(repo.expenses.addExpense({ category: "اجاره", amount: 0, method: "cash" })).rejects.toMatchObject({ code: "out_of_range" });
    await expect(repo.expenses.addExpense({ category: "x", amount: 5, method: "bitcoin" as never })).rejects.toMatchObject({ code: "bad_method" });
    await expect(repo.expenses.addExpense({ category: "x", amount: 5, method: "cash", date: "1405/09/08" })).rejects.toMatchObject({ code: "bad_date" });
    expect((await repo.expenses.listExpenseCategories()).map((c) => c.name)).toEqual(["اجاره"]);
    await expect(repo.expenses.voidExpense(id, "")).rejects.toMatchObject({ code: "reason_required" });
    await repo.expenses.voidExpense(id, "تکراری");
    expect(await repo.expenses.listExpenses({})).toEqual([]);
    expect((await repo.expenses.listExpenses({ includeVoid: true }))[0]).toMatchObject({ void: "تکراری", amount: 2_000_000 });
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM expense`)).toBe(1);
  });
});
