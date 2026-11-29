import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { basics, makeEnv, type TestEnv } from "./helpers";

type Op = { k: number; a: number; b: number; c: number };
const op = fc.record({ k: fc.integer({ min: 0, max: 11 }), a: fc.integer({ min: 0, max: 999 }), b: fc.integer({ min: 0, max: 999 }), c: fc.integer({ min: 0, max: 999 }) });

/** Applies one pseudo-random action; business-rule rejections are fine (they must leave nothing behind). */
async function apply(env: TestEnv, vids: string[], custId: string, o: Op): Promise<void> {
  const { repo } = env;
  const v = vids[o.a % vids.length];
  const qty = (o.b % 4) + 1;
  const numbers = (await repo.orders.listOrders({ limit: 200 })).map((x) => ({ n: x.number, s: x.status }));
  const pick = numbers.length ? numbers[o.c % numbers.length] : null;
  try {
    switch (o.k) {
      case 0: case 1: await repo.orders.createOrder({ customerId: custId, source: "whatsapp", lines: [{ variantId: v, qty }, { variantId: vids[(o.a + 1) % vids.length], qty: 1 }], confirmOversell: o.c % 2 === 0 }); break;
      case 2: await repo.orders.createOrder({ customerId: custId, source: "walkin", quick: true, lines: [{ variantId: v, qty }], confirmOversell: true }); break;
      case 3: if (pick) await repo.orders.deliverOrder(pick.n); break;
      case 4: if (pick) await repo.orders.cancelOrder(pick.n, "r", "credit"); break;
      case 5: if (pick) await repo.orders.updateOrder(pick.n, { lines: [{ variantId: v, qty }], confirmOversell: true }); break;
      case 6: await repo.purchases.receivePurchase([{ variantId: v, qty: qty + 2, unitCost: 1000 + o.c }], o.b); break;
      case 7: await repo.stock.adjustStock(v, (o.b % 7) - 3 || 1, "count"); break;
      case 8: if (pick) await repo.returns.recordReturn(pick.n, { kind: "return", lines: [{ variantId: v, qty: 1, restock: o.c % 2 === 0 }], refundMethod: "credit" }); break;
      case 9: if (pick) await repo.returns.recordReturn(pick.n, { kind: "exchange", lines: [{ variantId: v, qty: 1, restock: true }], refundMethod: "credit", addLines: [{ variantId: vids[(o.b) % vids.length], qty: 1 }], confirmOversell: true }); break;
      case 10: await repo.purchases.purchaseReturn([{ variantId: v, qty: 1 }], "r"); break;
      default: if (pick) await repo.orders.recordPayment(pick.n, { method: "cash", amount: 1 + (o.b % 5000) }); break;
    }
  } catch (e) {
    if (!(e instanceof Error) || e.name !== "DomainError") throw e;
  }
}

describe("NFR-12 / NFR-13: stock caches always equal the movements; order caches always equal their rows", () => {
  it("fast-check: 60 random sequences of up to 60 actions", async () => {
    await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 5, maxLength: 60 }), async (ops) => {
      const env = await makeEnv();
      const b = await basics(env);
      const vids = [b.S.id, b.M.id, b.L.id];
      for (const o of ops) await apply(env, vids, b.cust.id, o);
      expect(await env.repo.stock.checkStockIntegrity()).toEqual([]);
      expect(await env.repo.stock.checkOrderIntegrity()).toEqual([]);
      const fk = await env.db.query(`PRAGMA foreign_key_check`);
      expect(fk).toEqual([]);
    }), { numRuns: 60 });
  });

  it("10,000 random actions in one database (spec: NFR-12 acceptance), integrity checked every 1,000", async () => {
    const env = await makeEnv();
    const b = await basics(env);
    const vids = [b.S.id, b.M.id, b.L.id];
    let seed = 20261129;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const t0 = Date.now();
    for (let i = 1; i <= 10_000; i++) {
      await apply(env, vids, b.cust.id, { k: Math.floor(rnd() * 12), a: Math.floor(rnd() * 1000), b: Math.floor(rnd() * 1000), c: Math.floor(rnd() * 1000) });
      if (i % 1000 === 0) {
        expect(await env.repo.stock.checkStockIntegrity(), `after ${i} actions`).toEqual([]);
        expect(await env.repo.stock.checkOrderIntegrity(), `after ${i} actions`).toEqual([]);
      }
    }
    const movements = (await env.db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM stock_movement`))[0].n;
    console.log(`[stock-property] 10,000 actions in ${Date.now() - t0} ms, ${movements} movements`);
    expect(movements).toBeGreaterThan(5000);
  }, 600_000);

  it("FR-05: after 1 purchase, 1 order, 1 delivery, 1 return the history sums to on-hand", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.purchases.receivePurchase([{ variantId: b.S.id, qty: 5, unitCost: 600_000 }], 0);
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 2 }] });
    await repo.orders.deliverOrder(n);
    await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "credit" });
    const h = await repo.stock.listMovements({ variantId: b.S.id });
    expect(h.map((m) => m.type).reverse()).toEqual(["adjust", "purchase", "reserve", "release", "sale", "return_in"]);
    expect(h.reduce((a, m) => a + m.onHandDelta, 0)).toBe(10 + 5 - 2 + 1);
    expect((await repo.catalog.getVariant(b.S.id))!.onHand).toBe(14);
    expect(h.find((m) => m.type === "sale")).toMatchObject({ refNumber: n, unitCost: 600_000 });
  });

  it("movements are append-only at the database level", async () => {
    const env = await makeEnv();
    await basics(env);
    await expect(env.db.exec(`UPDATE stock_movement SET qty_on_hand_delta = 0`)).rejects.toThrow(/append-only/);
    await expect(env.db.exec(`DELETE FROM stock_movement`)).rejects.toThrow(/append-only/);
  });
});
