import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { basics, makeEnv } from "./helpers";

describe("close the day (A14, FR-43..46)", () => {
  it("expected cash = opening + cash in - cash refunds - cash expenses - cash paid to suppliers", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 600_000 }, { method: "card", amount: 400_000 }] });
    await repo.expenses.addExpense({ category: "حمل‌ونقل", amount: 50_000, method: "cash" });
    await repo.expenses.addExpense({ category: "اجاره", amount: 900_000, method: "transfer" });
    await repo.purchases.receivePurchase([{ variantId: b.M.id, qty: 1, unitCost: 100_000 }], 20_000, { method: "cash" });
    const p = await repo.reports.previewClose(undefined, 1_000_000);
    expect(p.figures).toMatchObject({ grossSales: 1_000_000, netSales: 1_000_000, paymentsIn: { cash: 600_000, card: 400_000, transfer: 0 }, expensesTotal: 950_000 });
    expect(p.figures.cash).toMatchObject({ cashIn: 600_000, cashExpenses: 50_000, cashPaidToSuppliers: 120_000 });
    expect(p.expectedCash).toBe(1_000_000 + 600_000 - 50_000 - 120_000);
    expect(p.figures.netProfit).toBe(400_000 - 950_000); // gross profit 400,000 - expenses
  });

  it("FR-44: difference needs a note; immutable after confirm; FR-45 next opening", async () => {
    const env = await makeEnv();
    const { repo, clock } = env;
    const b = await basics(env);
    await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] });
    await expect(repo.reports.closeDay({ counted: 2_950_000, openingCash: 2_000_000 })).rejects.toMatchObject({ code: "difference_note_required", details: { difference: -50_000 } });
    await expect(repo.reports.closeDay({ counted: 100, takenOut: 200, openingCash: 2_000_000, note: "x" })).rejects.toMatchObject({ code: "out_of_range" });
    const c = await repo.reports.closeDay({ counted: 3_000_000, takenOut: 2_000_000, openingCash: 2_000_000 });
    expect(c).toMatchObject({ date: "2026-11-29", openingCash: 2_000_000, expectedCash: 3_000_000, countedCash: 3_000_000, cashTakenOut: 2_000_000 });
    await expect(env.db.exec(`UPDATE day_close SET counted_cash = 1`)).rejects.toThrow(/immutable/);
    await expect(env.db.exec(`DELETE FROM day_close`)).rejects.toThrow(/immutable/);
    await expect(repo.reports.closeDay({ counted: 1 })).rejects.toMatchObject({ code: "already_closed" });
    clock.tehran("2026-11-30", "10:00");
    expect((await repo.reports.previewClose()).openingCash).toBe(1_000_000);
    await expect(repo.reports.closeDay({ counted: 0, date: "2026-12-05" })).rejects.toMatchObject({ code: "future_day" });
  });

  it("FR-46: anything recorded after the close (even at 'yesterday' o'clock) belongs to the next day", async () => {
    const env = await makeEnv();
    const { repo, clock } = env;
    const b = await basics(env);
    clock.tehran("2026-11-29", "21:00");
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }] });
    await repo.orders.deliverOrder(n);
    await repo.reports.closeDay({ counted: 0, openingCash: 0 });
    clock.tehran("2026-11-29", "21:30"); // same Tehran day, after the close
    await repo.orders.recordPayment(n, { method: "cash", amount: 400_000 });
    expect((await repo.orders.getOrder(n))!.payments[0].date).toBe("2026-11-30");
    expect((await repo.reports.figures("2026-11-29", "2026-11-29")).paymentsIn.cash).toBe(0);
    expect((await repo.reports.figures("2026-11-30", "2026-11-30")).paymentsIn.cash).toBe(400_000);
    // a void of a payment from a closed day books on the day it happens
    clock.tehran("2026-11-30", "09:00");
    await repo.reports.closeDay({ counted: 400_000, openingCash: 0, takenOut: 0 });
    clock.tehran("2026-12-01", "09:00");
    await repo.orders.voidPayment(n, (await repo.orders.getOrder(n))!.payments[0].id, "اشتباه");
    expect((await repo.reports.figures("2026-11-30", "2026-11-30")).paymentsIn.cash).toBe(400_000);
    expect((await repo.reports.figures("2026-12-01", "2026-12-01")).paymentsIn.cash).toBe(-400_000);
  });

  it("property: once a day is closed its figures never change, whatever happens afterwards", async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.integer({ min: 0, max: 5 }), { minLength: 4, maxLength: 14 }), async (ops) => {
      const env = await makeEnv();
      const { repo, clock } = env;
      const b = await basics(env);
      clock.tehran("2026-11-20", "10:00");
      const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 4 }, { variantId: b.M.id, qty: 2 }], payments: [{ method: "cash", amount: 300_000 }] });
      await repo.orders.deliverOrder(n);
      await repo.expenses.addExpense({ category: "حمل", amount: 10_000, method: "cash" });
      const closed = await repo.reports.closeDay({ counted: 290_000, openingCash: 0, note: "خرد" });
      const snapshot = JSON.stringify(closed.totals);
      for (const op of ops) {
        clock.advance(3_600_000 * 7);
        const o = (await repo.orders.getOrder(n))!;
        if (op === 0 && o.totals.remaining > 0) await repo.orders.recordPayment(n, { method: "card", amount: Math.min(100_000, o.totals.remaining) });
        else if (op === 1) await repo.expenses.addExpense({ category: "حمل", amount: 1000, method: "cash" });
        else if (op === 2) {
          const live = o.payments.find((p) => !p.void && !p.refund);
          if (live) await repo.orders.voidPayment(n, live.id, "t");
        } else if (op === 3) await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash" }).catch(() => undefined);
        else if (op === 4) await repo.purchases.receivePurchase([{ variantId: b.S.id, qty: 1, unitCost: 5 }], 0);
        else await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.M.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] }).catch(() => undefined);
        const again = await repo.reports.figures("2026-11-20", "2026-11-20");
        expect(JSON.stringify(again)).toBe(snapshot);
        expect(JSON.stringify((await repo.reports.getDayClose("2026-11-20"))!.totals)).toBe(snapshot);
      }
    }), { numRuns: 20 });
  });
});
