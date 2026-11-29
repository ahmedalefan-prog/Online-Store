import { describe, expect, it } from "vitest";
import { orderTotals, payStatus } from "../../data/orders";
import { CUSTOMERS } from "../../fixtures/customers";
import { ORDERS } from "../../fixtures/orders";
import { PRODUCTS } from "../../fixtures/products";
import { DAY, HOME } from "../../fixtures/shop";
import { buildBackup, MemoryPhotoStore, restoreBackup } from "../backup";
import { openMemoryDatabase } from "../open";
import { seedDemo } from "../seed";
import { makeEnv } from "./helpers";

describe("seed: prototype fixtures in the database", () => {
  it("loads Persian names, barcodes, stock and orders; every invariant holds from the first row", async () => {
    const env = await makeEnv({ seed: true, device: true });
    const { repo } = env;
    expect(await env.db.query(`PRAGMA foreign_key_check`)).toEqual([]);
    expect(await repo.stock.checkStockIntegrity()).toEqual([]);
    expect(await repo.stock.checkOrderIntegrity()).toEqual([]);
    expect((await repo.catalog.listProducts({ limit: 100 })).length).toBe(PRODUCTS.length);
    expect((await repo.parties.listCustomers({ limit: 100 })).length).toBe(CUSTOMERS.length);
    const p1 = (await repo.catalog.getProduct("p-001"))!;
    expect(p1.name).toBe("مانتو کتان یقه‌دار");
    expect(p1.variants.length).toBe(12);
    const fx = PRODUCTS[0].variants.find((v) => v.color === "مشکی" && v.size === "S")!;
    expect(p1.variants.find((v) => v.id === fx.id)).toMatchObject({ barcode: fx.barcode, onHand: fx.onHand, reserved: fx.reserved });
    for (const p of PRODUCTS) for (const v of p.variants) {
      const got = (await repo.catalog.getVariant(v.id))!;
      expect([got.onHand, got.reserved, got.barcode]).toEqual([v.onHand, v.reserved, v.barcode]);
    }
    expect(await repo.deviceLocal.getDeviceLocal()).toMatchObject({ setupComplete: true, hasPin: true });
    expect((await repo.deviceLocal.verifyPin("1234")).ok).toBe(true);
    await expect(seedDemo(repo.ctx)).rejects.toThrow(/empty database/);
  });

  it("every fixture order has the same totals, paid, remaining and payment status as the prototype's orderTotals/payStatus", async () => {
    const env = await makeEnv({ seed: true });
    for (const fo of ORDERS) {
      const o = (await env.repo.orders.getOrder(fo.number))!;
      const t = orderTotals(fo);
      expect(o.totals, `order ${fo.number}`).toMatchObject({ total: t.total, returned: t.returned, paid: t.paid, remaining: t.remaining, subtotal: t.subtotal, lineDiscount: t.lineDiscount });
      expect(o.payStatus, `order ${fo.number}`).toBe(payStatus(fo));
      expect(o.status).toBe(fo.status);
      expect(o.lines.length).toBe(fo.lines.length);
      expect(o.installments.map((i) => [i.n, i.amount, i.paid])).toEqual(fo.installments.map((i) => [i.n, i.amount, i.paid]));
    }
  });

  it("today's figures reproduce the prototype's constants (Home / Close-the-day, docs/screens.md 4.1, 4.8)", async () => {
    const env = await makeEnv({ seed: true });
    const { repo } = env;
    const f = await repo.reports.figures("2026-11-29", "2026-11-29");
    expect(f).toMatchObject({ grossSales: DAY.grossSales, discounts: DAY.discounts, returns: DAY.returns, netSales: DAY.netSales, deliveryFees: DAY.deliveryFees, expensesTotal: DAY.expenses });
    expect(f.paymentsIn).toEqual({ cash: DAY.inCash, card: DAY.inCard, transfer: DAY.inTransfer });
    expect(f.refunds.cash).toBe(DAY.refundCash);
    const p = await repo.reports.previewClose();
    expect(p).toMatchObject({ openingCash: DAY.openingCash, expectedCash: DAY.expectedCash, alreadyClosed: false });
    const h = await repo.reports.homeSummary();
    expect(h).toMatchObject({ netSales: DAY.netSales, newOrders: HOME.newOrders, dueToday: { count: 1, total: 400_000 }, overdue: { count: 2, total: 1_000_000 }, nextWeek: { count: HOME.nextWeekCount, total: HOME.nextWeekTotal }, backupOverdue: false });
    expect(h.dueToday.count + h.overdue.count).toBe(HOME.dueCount);
    expect(h.dueToday.total + h.overdue.total).toBe(HOME.dueTotal);
    expect(h.lastBackupKind).toBe("full");
    console.log(`[seed] low-stock variants: ${h.lowStock} (prototype constant HOME.lowStock = ${HOME.lowStock})`);
  });

  it("close the seeded day: expected 2,690,000; counted differs -> note needed; FR-45 next opening", async () => {
    const env = await makeEnv({ seed: true });
    const { repo } = env;
    await expect(repo.reports.closeDay({ counted: 2_690_000 + 50_000 })).rejects.toMatchObject({ code: "difference_note_required" });
    const c = await repo.reports.closeDay({ counted: 2_690_000, takenOut: 1_690_000 });
    expect(c).toMatchObject({ expectedCash: 2_690_000, openingCash: 1_000_000 });
    env.clock.advance(86_400_000);
    expect((await repo.reports.previewClose()).openingCash).toBe(1_000_000);
  });

  it("reports for 7 and 30 days, top products, sources, stock value, debts; Home series has gaps, not zeros", async () => {
    const env = await makeEnv({ seed: true });
    const { repo } = env;
    const month = await repo.reports.report("month");
    expect(month.figures.netSales).toBeGreaterThan(month.figures.grossSales * 0.5);
    expect(month.topByQty[0].qty).toBeGreaterThanOrEqual(month.topByQty[1].qty);
    expect(month.bySource.length).toBeGreaterThan(1);
    expect(month.stock.valueAtCost).toBeGreaterThan(0);
    expect(month.debtOutstanding).toBeGreaterThan(0);
    const week = await repo.reports.report("week");
    expect(week.figures.netSales).toBeLessThanOrEqual(month.figures.netSales);
    const s7 = await repo.reports.salesSeries("7");
    expect(s7.points.length).toBe(7);
    expect(s7.points.some((p) => p.v === null)).toBe(true);
    expect(s7.today).toBe(DAY.netSales);
    env.clock.tehran("2026-11-29", "15:00");
    const hours = await repo.reports.salesSeries("today");
    expect(hours.points.at(-1)!.v).toBe(DAY.netSales);
  });

  it("a seeded database survives a full backup / restore", async () => {
    const env = await makeEnv({ seed: true });
    const built = await buildBackup(env.repo.ctx, "full", new MemoryPhotoStore());
    const target = await makeEnv();
    await restoreBackup(target.db, built.bytes, new MemoryPhotoStore());
    expect(await target.repo.stock.checkStockIntegrity()).toEqual([]);
    expect((await target.repo.orders.listOrders({ limit: 1000 })).length).toBe(ORDERS.length);
    expect((await target.repo.reports.figures("2026-11-29", "2026-11-29")).netSales).toBe(DAY.netSales);
  });

  it("openMemoryDatabase is the one-call entry for the web preview", async () => {
    const { repo, db } = await openMemoryDatabase({ seed: true, device: true, ctx: { pinIterations: 1000 } });
    expect((await repo.orders.getOrder(1052))!.status).toBe("new");
    await db.close();
  });
});
