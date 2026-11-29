import { describe, expect, it } from "vitest";
import { listOrdersSql } from "../repositories/orders";
import { makeEnv, type TestEnv } from "./helpers";

const ms = async <T>(fn: () => Promise<T>): Promise<[T, number]> => {
  const t = performance.now();
  const r = await fn();
  return [r, performance.now() - t];
};
/** median of n runs after one warm-up */
async function time(fn: () => Promise<unknown>, n = 5): Promise<number> {
  await fn();
  const xs: number[] = [];
  for (let i = 0; i < n; i++) xs.push((await ms(fn))[1]);
  return xs.sort((a, b) => a - b)[Math.floor(n / 2)];
}

/** Design limit (data-model): 100,000 orders, 6,000 variants, 500 customers; lines, payments and movements for each order. Pure SQL so loading takes seconds. */
async function loadDesignLimit(env: TestEnv): Promise<number> {
  const { db } = env;
  const t = performance.now();
  await db.exec(`INSERT INTO size_system (id, name, kind, values_json, created_at, updated_at) VALUES ('ss', 'x', 'letters', '[]', 'z', 'z')`);
  await db.exec(`INSERT INTO category (id, name, size_system_id, created_at, updated_at) VALUES ('cat', 'c', 'ss', 'z', 'z')`);
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 1000) INSERT INTO product (id, name, category_id, sale_price, search_text, created_at, updated_at) SELECT 'p' || i, 'محصول ' || i, 'cat', 1000000, 'محصول ' || i, 'z', 'z' FROM s`);
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 6000) INSERT INTO variant (id, product_id, size, colour, barcode, avg_cost, on_hand, created_at, updated_at) SELECT 'v' || i, 'p' || (i % 1000 + 1), 'S' || i, 'c', '2' || substr('000000000000' || i, -12), 600000, 0, 'z', 'z' FROM s`);
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 500) INSERT INTO customer (id, name, phone, phone_key, search_text, created_at, updated_at) SELECT 'c' || i, 'مشتری ' || i, '+9891' || substr('00000000' || i, -8), '91' || substr('00000000' || i, -8), 'مشتری ' || i, 'z', 'z' FROM s`);
  // 100,000 orders over ~4 years (about 68 a day): 3% cancelled, the newest 40 are `new`, ~10% of delivered ones are not fully paid
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 100000)
    INSERT INTO orders (id, number, kind, source, customer_id, status, payment_status, invoice_discount, delivery_fee, total, paid, returned, business_date, delivered_at, delivered_business_date, created_at, updated_at)
    SELECT 'o' || i, i, CASE WHEN i % 3 = 0 THEN 'quick_sale' ELSE 'order' END, CASE i % 5 WHEN 0 THEN 'whatsapp' WHEN 1 THEN 'telegram' WHEN 2 THEN 'walkin' WHEN 3 THEN 'instagram' ELSE 'other' END,
      CASE WHEN i % 4 = 0 THEN NULL ELSE 'c' || (i % 500 + 1) END,
      CASE WHEN i > 99960 THEN 'new' WHEN i % 33 = 0 THEN 'cancelled' ELSE 'delivered' END,
      CASE WHEN i % 10 = 0 AND i <= 99960 AND i % 33 <> 0 THEN 'partial' ELSE 'paid' END,
      0, 0, 1000000, CASE WHEN i % 10 = 0 THEN 500000 ELSE 1000000 END, 0,
      date('2022-12-01', '+' || (i / 69) || ' days'), '2022-12-01T10:00:00.000Z', date('2022-12-01', '+' || (i / 69) || ' days'), '2022-12-01T10:00:00.000Z', '2022-12-01T10:00:00.000Z' FROM s`);
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 100000)
    INSERT INTO order_line (id, order_id, line_no, variant_id, qty, unit_price, line_discount, unit_cost, sale_at, sale_business_date)
    SELECT 'l' || i, 'o' || i, 1, 'v' || (i % 6000 + 1), 1, 1000000, 0, 600000, '2022-12-01T10:00:00.000Z', date('2022-12-01', '+' || (i / 69) || ' days') FROM s`);
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 100000)
    INSERT INTO payment (id, order_id, direction, method, amount, received_at, business_date)
    SELECT 'pay' || i, 'o' || i, 'in', CASE i % 3 WHEN 0 THEN 'cash' WHEN 1 THEN 'card' ELSE 'transfer' END, CASE WHEN i % 10 = 0 THEN 500000 ELSE 1000000 END, '2022-12-01T10:00:00.000Z', date('2022-12-01', '+' || (i / 69) || ' days') FROM s`);
  await db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 200000)
    INSERT INTO stock_movement (id, variant_id, type, qty_on_hand_delta, qty_reserved_delta, ref_type, ref_id, at, business_date)
    SELECT 'm' || i, 'v' || (i % 6000 + 1), 'sale', -1, 0, 'order', 'o' || (i / 2 + 1), '2022-12-01T10:00:00.' || substr('000000' || i, -6) || 'Z', '2022-12-01' FROM s`);
  return performance.now() - t;
}

describe("NFR-05..07 performance smoke at the design limit (100,000 orders) on sql.js", () => {
  it("indexes are used and the main list returns a page in < 200 ms", async () => {
    const env = await makeEnv();
    const loadMs = await loadDesignLimit(env);
    const { repo, db } = env;
    expect((await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM orders`))[0].n).toBe(100_000);
    console.log(`[perf] loaded 100,000 orders + 100,000 lines + 100,000 payments + 200,000 movements + 6,000 variants in ${Math.round(loadMs)} ms`);

    // ---- query plans of the hot queries ----
    const plan = async (sql: string, params: unknown[] = []) => (await db.query<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params)).map((r) => r.detail).join(" | ");
    const lp = async (o: Parameters<typeof listOrdersSql>[0]) => {
      const q = listOrdersSql(o);
      return plan(q.sql, q.params);
    };
    const plans = {
      delivered: await lp({ tab: "delivered" }),
      open: await lp({ tab: "open" }),
      openPage2: await lp({ tab: "open", before: 90_000 }),
      all: await lp({}),
      allPage2: await lp({ before: 50_000 }),
      cancelled: await lp({ tab: "cancelled" }),
      source: await lp({ source: "telegram" }),
      customer: await lp({ customerId: "c7" }),
      paymentsByOrder: await plan(`SELECT * FROM payment WHERE order_id = 'o500'`),
      linesByOrder: await plan(`SELECT * FROM order_line WHERE order_id = 'o500'`),
      movementsByVariant: await plan(`SELECT * FROM stock_movement WHERE variant_id = 'v77' ORDER BY at DESC, id DESC LIMIT 100`),
      salesByDay: await plan(`SELECT SUM(qty * unit_price) FROM order_line WHERE sale_business_date BETWEEN '2026-11-01' AND '2026-11-29'`),
      paymentsByDay: await plan(`SELECT method, SUM(amount) FROM payment WHERE business_date BETWEEN '2026-11-01' AND '2026-11-29' GROUP BY method`),
      byBarcode: await plan(`SELECT * FROM variant WHERE barcode = '2000000000077'`),
      byNumber: await plan(`SELECT * FROM orders WHERE number = 4321`),
    };
    for (const [k, p] of Object.entries(plans)) {
      console.log(`[plan] ${k}: ${p}`);
      expect(p, k).toMatch(/USING (COVERING )?INDEX/);
      expect(p, k).not.toMatch(/USE TEMP B-TREE FOR ORDER BY/);
      expect(p.replace(/SEARCH c USING INTEGER|SEARCH c USING (COVERING )?INDEX sqlite_autoindex_customer_1/g, ""), k).not.toMatch(/SCAN o(?! USING)/);
    }
    expect(plans.open).toContain("idx_orders_open");
    expect(plans.delivered).toContain("idx_orders_status_number");

    // ---- timings through the repository (what the screens call) ----
    const t = {
      listDelivered: await time(() => repo.orders.listOrders({ tab: "delivered" })),
      listOpen: await time(() => repo.orders.listOrders({ tab: "open" })),
      listAll: await time(() => repo.orders.listOrders({})),
      listAllPage2000: await time(() => repo.orders.listOrders({ before: 50_000 })),
      listSource: await time(() => repo.orders.listOrders({ source: "telegram" })),
      listCustomer: await time(() => repo.orders.listOrders({ customerId: "c7" })),
      listCancelled: await time(() => repo.orders.listOrders({ tab: "cancelled" })),
      getOrder: await time(() => repo.orders.getOrder(50_000)),
      searchName: await time(() => repo.search.searchAll("محصول 77")),
      searchPhone: await time(() => repo.search.searchAll("91000012")),
      searchOrderNo: await time(() => repo.search.searchAll("1234")),
      customersWithDebt: await time(() => repo.parties.listCustomers({ debtOnly: true })),
      products: await time(() => repo.catalog.listProducts({})),
      movements: await time(() => repo.stock.listMovements({ variantId: "v77" })),
      home: await time(() => repo.reports.homeSummary()),
      lowStock: await time(() => repo.stock.lowStockCount()),
      dayClosePreview: await time(() => repo.reports.previewClose("2026-11-29", 0)),
      report7: await time(() => repo.reports.report("week")),
      report31: await time(() => repo.reports.report("month")),
      series30: await time(() => repo.reports.salesSeries("30")),
    };
    console.log(`[perf] median ms of 5 runs on sql.js (Node): ${JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v * 10) / 10])))}`);
    for (const k of ["listDelivered", "listOpen", "listAll", "listAllPage2000", "listSource", "listCustomer", "listCancelled"] as const) expect(t[k], k).toBeLessThan(200);
    for (const k of ["searchName", "searchPhone", "searchOrderNo"] as const) expect(t[k], k).toBeLessThan(300); // NFR-05
    expect(t.report31).toBeLessThan(2000); // NFR-07
    expect(t.dayClosePreview).toBeLessThan(1000); // NFR-07
    // the page is right
    const page = await repo.orders.listOrders({ tab: "delivered" });
    expect(page.length).toBe(50);
    expect(page[0].number).toBeGreaterThan(page[49].number);
  }, 600_000);
});
