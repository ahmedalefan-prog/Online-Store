import { describe, expect, it } from "vitest";
import { basics, makeEnv, sumRows } from "./helpers";

describe("orders: lifecycle and stock", () => {
  it("FR-11/13/21: save reserves, delivery takes stock, numbers never reused", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n1 = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 2 }] });
    const n2 = await repo.orders.createOrder({ customerId: b.cust.id, source: "telegram", lines: [{ variantId: b.S.id, qty: 1 }] });
    expect([n1, n2]).toEqual([1, 2]);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: 10, reserved: 3, available: 7 });
    await repo.orders.cancelOrder(n2, "منصرف شد", null);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: 10, reserved: 2 });
    await repo.orders.deliverOrder(n1);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: 8, reserved: 0 });
    const n3 = await repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] });
    expect(n3).toBe(3); // 2 was cancelled and is not reused
    expect(await repo.stock.checkStockIntegrity()).toEqual([]);
    const o = (await repo.orders.getOrder(n1))!;
    expect(o).toMatchObject({ status: "delivered", payStatus: "unpaid" });
    expect(o.lines[0].unitCost).toBe(600_000); // cost snapshot at delivery
    expect(o.deliveredDate).toBe("2026-11-29");
  });

  it("FR-12 example: total 1,000,000, paid 400,000 -> new · partial; after delivery delivered · partial", async () => {
    const env = await makeEnv();
    const b = await basics(env);
    const n = await env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 400_000 }] });
    expect(await env.repo.orders.getOrder(n)).toMatchObject({ status: "new", payStatus: "partial", totals: { total: 1_000_000, paid: 400_000, remaining: 600_000 } });
    await env.repo.orders.deliverOrder(n);
    expect(await env.repo.orders.getOrder(n)).toMatchObject({ status: "delivered", payStatus: "partial" });
  });

  it("FR-14: edit only while new; reservations are diffed; cancel needs a refund decision", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 2 }, { variantId: b.M.id, qty: 1 }], payments: [{ method: "cash", amount: 200_000 }] });
    await repo.orders.updateOrder(n, { lines: [{ variantId: b.S.id, qty: 1 }, { variantId: b.M.id, qty: 3 }], deliveryFee: 50_000 });
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ reserved: 1 });
    expect(await repo.catalog.getVariant(b.M.id)).toMatchObject({ reserved: 3 });
    expect((await repo.orders.getOrder(n))!.totals.total).toBe(4_050_000);
    await expect(repo.orders.cancelOrder(n, "why", null)).rejects.toMatchObject({ code: "refund_required" });
    await repo.orders.cancelOrder(n, "why", "credit");
    expect((await repo.parties.getCustomer(b.cust.id))!.credit).toBe(200_000);
    expect(await repo.catalog.getVariant(b.S.id)).toMatchObject({ reserved: 0 });
    expect((await repo.orders.getOrder(n))).toMatchObject({ status: "cancelled", payStatus: null, totals: { paid: 0 } });
    await expect(repo.orders.updateOrder(n, { deliveryFee: 1 })).rejects.toMatchObject({ code: "order_not_editable" });
    await expect(repo.orders.deliverOrder(n)).rejects.toMatchObject({ code: "order_not_new" });
    await repo.orders.updateOrder(n, { notes: "ملاحظه" }); // notes stay editable
    expect(await repo.stock.checkStockIntegrity()).toEqual([]);
  });

  it("an order cannot be edited below what was already paid", async () => {
    const env = await makeEnv();
    const b = await basics(env);
    const n = await env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 2 }], payments: [{ method: "cash", amount: 1_500_000 }] });
    await expect(env.repo.orders.updateOrder(n, { lines: [{ variantId: b.S.id, qty: 1 }] })).rejects.toMatchObject({ code: "total_below_paid" });
    expect(await env.repo.catalog.getVariant(b.S.id)).toMatchObject({ reserved: 2 });
  });

  it("FR-15 / A9: overselling needs explicit confirmation, then stock goes negative and shows as low", async () => {
    const env = await makeEnv();
    const b = await basics(env);
    const err = await env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.L.id, qty: 2 }] }).catch((e) => e);
    expect(err).toMatchObject({ code: "insufficient_stock", details: { shortages: [{ variantId: b.L.id, available: 0, requested: 2 }] } });
    expect((await env.repo.catalog.getVariant(b.L.id))!.reserved).toBe(0); // nothing written
    await env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.L.id, qty: 2 }], confirmOversell: true });
    expect(await env.repo.catalog.getVariant(b.L.id)).toMatchObject({ onHand: 0, reserved: 2, available: -2 });
  });

  it("FR-17..19: quick sale takes stock at save; credit sale needs a customer", async () => {
    const env = await makeEnv();
    const b = await basics(env);
    await expect(env.repo.orders.createOrder({ customerId: null, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 300_000 }] })).rejects.toMatchObject({ code: "customer_required_for_credit" });
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM orders`)).toBe(0);
    expect((await env.db.query<{ n: number }>(`SELECT next_order_number AS n FROM settings`))[0].n).toBe(1); // number not consumed
    const n = await env.repo.orders.createOrder({ customerId: b.cust.id, source: "walkin", quick: true, lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 300_000 }] });
    expect(await env.repo.orders.getOrder(n)).toMatchObject({ quick: true, status: "delivered", payStatus: "partial" });
    expect(await env.repo.catalog.getVariant(b.S.id)).toMatchObject({ onHand: 9 });
  });

  it("NFR-11 logic: a failure in the middle of a save rolls EVERYTHING back", async () => {
    const env = await makeEnv();
    const b = await basics(env);
    const before = await env.repo.stock.listMovements({});
    await expect(env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }, { variantId: "no-such-variant", qty: 1 }] })).rejects.toMatchObject({ code: "variant_not_found" });
    // fails after rows are written: payment larger than the total
    await expect(env.repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }], payments: [{ method: "cash", amount: 5_000_000 }] })).rejects.toMatchObject({ code: "payment_exceeds_balance" });
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM orders`)).toBe(0);
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM order_line`)).toBe(0);
    expect(await env.repo.stock.listMovements({})).toEqual(before);
    expect(await env.repo.catalog.getVariant(b.S.id)).toMatchObject({ reserved: 0 });
    expect((await env.db.query<{ n: number }>(`SELECT next_order_number AS n FROM settings`))[0].n).toBe(1);
  });

  it("validates inputs: fractions, negatives, archived products, unknown source", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.S.id, qty: 1.5 }] })).rejects.toMatchObject({ code: "not_integer" });
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.S.id, qty: 0 }] })).rejects.toMatchObject({ code: "out_of_range" });
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.S.id, qty: 1, discount: 2_000_000 }] })).rejects.toMatchObject({ code: "out_of_range" });
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.S.id, qty: 1 }], invoiceDiscount: 2_000_000 })).rejects.toMatchObject({ code: "discount_too_large" });
    await expect(repo.orders.createOrder({ customerId: null, source: "fax" as never, lines: [{ variantId: b.S.id, qty: 1 }] })).rejects.toMatchObject({ code: "bad_source" });
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [] })).rejects.toMatchObject({ code: "no_lines" });
    await repo.catalog.archiveProduct(b.pid, true);
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.S.id, qty: 1 }] })).rejects.toMatchObject({ code: "archived_item" });
  });

  it("FR-9: archive instead of delete; archived items vanish from lists but stay in history", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }] });
    await repo.catalog.archiveProduct(b.pid, true);
    await repo.parties.archiveCustomer(b.cust.id, true);
    await repo.parties.archiveSupplier(b.sup, true);
    expect((await repo.catalog.listProducts({})).length).toBe(0);
    expect((await repo.catalog.listProducts({ archived: true })).length).toBe(1);
    expect((await repo.parties.listCustomers({})).length).toBe(0);
    expect((await repo.parties.listSuppliers({})).length).toBe(0);
    expect((await repo.orders.getOrder(n))!.lines[0].productName).toBe("پیراهن");
  });

  it("listOrders: tabs, keyset paging, source filter (FR-22)", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    for (let i = 0; i < 7; i++) await repo.orders.createOrder({ customerId: b.cust.id, source: i % 2 ? "telegram" : "whatsapp", lines: [{ variantId: b.S.id, qty: 1 }] });
    await repo.orders.deliverOrder(1);
    await repo.orders.recordPayment(1, { method: "cash", amount: 1_000_000 });
    await repo.orders.cancelOrder(2, "x", null);
    expect((await repo.orders.listOrders({ tab: "open" })).map((o) => o.number)).toEqual([7, 6, 5, 4, 3]);
    expect((await repo.orders.listOrders({ tab: "delivered" })).map((o) => o.number)).toEqual([1]);
    expect((await repo.orders.listOrders({ tab: "cancelled" })).map((o) => o.number)).toEqual([2]);
    const page1 = await repo.orders.listOrders({ limit: 3 });
    const page2 = await repo.orders.listOrders({ limit: 3, before: page1[2].number });
    expect([...page1, ...page2].map((o) => o.number)).toEqual([7, 6, 5, 4, 3, 2]);
    expect((await repo.orders.listOrders({ source: "telegram" })).every((o) => o.source === "telegram")).toBe(true);
    // a delivered but unpaid order is in both "open" and "delivered" (v5 decision)
    await repo.orders.deliverOrder(3);
    expect((await repo.orders.listOrders({ tab: "open" })).map((o) => o.number)).toContain(3);
    expect((await repo.orders.listOrders({ tab: "delivered" })).map((o) => o.number)).toContain(3);
  });
});

describe("stock adjustments and low stock", () => {
  it("FR-06: reason required; damage becomes a `damaged` movement; FR-05 history sums to on-hand", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await expect(repo.stock.adjustStock(b.S.id, -1, "" as never)).rejects.toMatchObject({ code: "reason_required" });
    await expect(repo.stock.adjustStock(b.S.id, 0, "count")).rejects.toMatchObject({ code: "zero_adjustment" });
    await repo.stock.adjustStock(b.S.id, -2, "damage", "پاره شده");
    await repo.stock.setCountedStock(b.S.id, 5);
    const v = (await repo.catalog.getVariant(b.S.id))!;
    expect(v.onHand).toBe(5);
    const hist = await repo.stock.listMovements({ variantId: b.S.id });
    expect(hist.map((m) => m.type)).toEqual(["adjust", "damaged", "adjust"]); // newest first: count, damage, opening
    expect(hist.reduce((a, m) => a + m.onHandDelta, 0)).toBe(5);
  });

  it("FR-08: low = something left and available <= threshold (variant ?? product ?? category ?? global 2)", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    expect(await repo.stock.lowStockCount()).toBe(0);
    await repo.stock.setCountedStock(b.S.id, 2);
    expect((await repo.stock.lowStock()).map((r) => r.variantId)).toEqual([b.S.id]);
    await repo.catalog.saveProduct({ id: b.pid, name: "پیراهن", categoryId: b.cat, price: 1_000_000, defaultThreshold: 12, variants: [{ id: b.S.id, size: "S", color: "مشکی" }, { id: b.M.id, size: "M", color: "مشکی" }, { id: b.L.id, size: "L", color: "مشکی" }] });
    expect((await repo.stock.lowStock()).map((r) => r.variantId).sort()).toEqual([b.S.id, b.M.id].sort()); // L is sold out, a separate state
    await repo.settings.updateSettings({ lowStockDefault: 3 });
    expect(await repo.stock.lowStockCount()).toBe(2);
  });
});

describe("catalog", () => {
  it("variants are unique per size/colour and per barcode; barcodes are generated EAN-13", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    expect(b.S.barcode).toMatch(/^20\d{11}$/);
    const ean = (code: string) => { let s = 0; for (let i = 0; i < 12; i++) s += Number(code[i]) * (i % 2 ? 3 : 1); return (10 - (s % 10)) % 10 === Number(code[12]); };
    expect(ean(b.S.barcode)).toBe(true);
    expect(new Set([b.S.barcode, b.M.barcode, b.L.barcode]).size).toBe(3);
    await expect(repo.catalog.saveProduct({ name: "x", categoryId: b.cat, price: 1, variants: [{ size: "S", color: "a", barcode: b.S.barcode }] })).rejects.toMatchObject({ code: "barcode_taken" });
    await expect(repo.catalog.saveProduct({ name: "x", categoryId: b.cat, price: 1, variants: [{ size: "S", color: "a", barcode: "ab" }] })).rejects.toMatchObject({ code: "bad_barcode" });
    const found = await repo.catalog.findByBarcode(b.M.barcode);
    expect(found?.variant.id).toBe(b.M.id);
    expect(await repo.catalog.findByBarcode("0000000000000")).toBeNull();
  });
  it("price override wins over the product price (data-model key rule); FR-55 import is all-or-nothing", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.catalog.saveProduct({ id: b.pid, name: "پیراهن", categoryId: b.cat, price: 1_000_000, variants: [{ id: b.S.id, size: "S", color: "مشکی", priceOverride: 1_200_000 }] });
    expect((await repo.catalog.getVariant(b.S.id))!.unitPrice).toBe(1_200_000);
    expect((await repo.catalog.getVariant(b.M.id))!.unitPrice).toBe(1_000_000);
    const n = await repo.catalog.listProducts({});
    await expect(repo.catalog.importProducts([
      { name: "جدید ۱", categoryId: b.cat, price: 10, variants: [{ size: "S", color: "a", onHand: 1 }] },
      { name: "جدید ۲", categoryId: "no-such-category", price: 10, variants: [{ size: "S", color: "a" }] },
    ])).rejects.toMatchObject({ code: "category_not_found" });
    expect(await repo.catalog.listProducts({})).toEqual(n);
    expect(await repo.catalog.importProducts([{ name: "جدید ۱", categoryId: b.cat, price: 10, variants: [{ size: "S", color: "a", onHand: 1 }] }])).toEqual({ created: 1, variants: 1 });
  });
  it("categories reuse a size system and are archived, not deleted", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const a = await repo.catalog.saveCategory({ name: "A", system: "letters", sizes: ["S", "M"] });
    await repo.catalog.saveCategory({ name: "B", system: "letters", sizes: ["S", "M"] });
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM size_system`)).toBe(1);
    await repo.catalog.archiveCategory(a, true);
    expect((await repo.catalog.listCategories()).map((c) => c.name)).toEqual(["B"]);
    expect((await repo.catalog.listCategories({ includeArchived: true })).length).toBe(2);
    await expect(repo.catalog.saveCategory({ name: "C", system: "free", sizes: [] })).rejects.toMatchObject({ code: "sizes_required" });
  });
});

describe("customers and search", () => {
  it("FR-26: phone unique and normalised; the existing customer is offered", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const a = await repo.parties.addCustomer("زهرا", "09121234567");
    expect(a.phone).toBe("09121234567");
    const err = await repo.parties.addCustomer("دیگری", "+98 912 123 4567").catch((e) => e);
    expect(err).toMatchObject({ code: "phone_taken", details: { existingId: a.id } });
    expect((await repo.parties.findCustomerByPhone("۰۹۱۲۱۲۳۴۵۶۷"))!.id).toBe(a.id);
    await expect(repo.parties.addCustomer("  ", "09120000000")).rejects.toMatchObject({ code: "name_required" });
    await expect(repo.parties.addCustomer("x", "12")).rejects.toMatchObject({ code: "bad_phone" });
    expect((await repo.parties.addCustomer("بدون تلفن")).phone).toBeUndefined();
    expect((await repo.parties.addCustomer("بدون تلفن ۲")).phone).toBeUndefined(); // several customers without a phone are fine
  });
  it("FR-60: Arabic/Persian letters and digits, partial phone, order number prefix", async () => {
    const env = await makeEnv({ seed: true });
    const { repo } = env;
    expect((await repo.search.searchAll("كريمي")).customers.map((c) => c.name)).toContain("زهرا کریمی");
    expect((await repo.search.searchAll("0912")).customers.length).toBeGreaterThan(0);
    expect((await repo.search.searchAll("۰۹۱۲۱۲۳۴۵")).customers[0].name).toBe("مریم حسینی");
    expect((await repo.search.searchAll("مانتو")).products.length).toBeGreaterThan(3);
    expect((await repo.search.searchAll(String(Number((await repo.catalog.getProduct("p-001"))!.variants[0].barcode)))).products[0]).toMatchObject({ id: "p-001", matchedBarcode: expect.any(String) });
    expect((await repo.search.searchAll("1052")).orders.map((o) => o.number)).toEqual([1052]);
    expect((await repo.search.searchAll("104")).orders.map((o) => o.number)).toEqual(expect.arrayContaining([1040, 1041, 1042, 1043, 1044, 1046, 1047, 1048, 1049]));
    expect(await repo.search.searchAll("   ")).toEqual({ products: [], customers: [], orders: [] });
  });
});

describe("settings, drafts, device-local simple flags", () => {
  it("FR-63: auto-lock 1..1440 or null; 0 and 1441 are rejected", async () => {
    const env = await makeEnv();
    const { repo } = env;
    expect((await repo.settings.getSettings()).privacyRehideMinutes).toBe(5);
    for (const bad of [0, 1441, -1, 2.5]) await expect(repo.settings.updateSettings({ privacyRehideMinutes: bad })).rejects.toMatchObject({ code: "bad_rehide" });
    expect((await repo.settings.updateSettings({ privacyRehideMinutes: 1440 })).privacyRehideMinutes).toBe(1440);
    expect((await repo.settings.updateSettings({ privacyRehideMinutes: null })).privacyRehideMinutes).toBeNull();
    await expect(repo.settings.updateSettings({ lastBackupAt: "x" })).rejects.toMatchObject({ code: "use_record_backup" });
    await expect(repo.settings.updateSettings({ currencyDisplay: "euro" as never })).rejects.toMatchObject({ code: "bad_currency" });
    expect((await repo.settings.updateSettings({ currencyDisplay: "rial", shopName: "بوتیک" })).currencyDisplay).toBe("rial");
  });
  it("FR-16 drafts and the 5,000-row app_log cap", async () => {
    const env = await makeEnv();
    const { repo } = env;
    await repo.settings.saveDraft("order", { lines: [1, 2] });
    expect(await repo.settings.getDraft("order")).toEqual({ lines: [1, 2] });
    await repo.settings.clearDraft("order");
    expect(await repo.settings.getDraft("order")).toBeNull();
    await env.db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 5005) INSERT INTO app_log (id, at, level, message) SELECT 'l' || i, '2026-01-01T00:00:00.' || substr('000' || (i % 1000), -3) || 'Z', 'info', 'm' FROM s`);
    await repo.settings.logApp("info", "one more");
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM app_log`)).toBe(5000);
  });
  it("FR-65/67: last backup bookkeeping and the overdue rule (monthly default, either kind resets)", async () => {
    const env = await makeEnv();
    const { repo, clock } = env;
    const b = await basics(env);
    expect(await repo.settings.backupOverdue()).toBe(false); // never backed up but no orders yet
    await repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.S.id, qty: 1 }], quick: true, payments: [{ method: "cash", amount: 1_000_000 }] });
    expect(await repo.settings.backupOverdue()).toBe(true);
    await repo.settings.recordBackupShared("full", { fileName: "a.zip", sizeBytes: 10, photoCount: 0 });
    expect(await repo.settings.backupOverdue()).toBe(false);
    clock.advance(31 * 86_400_000);
    expect(await repo.settings.backupOverdue()).toBe(true);
    await repo.settings.recordBackupShared("data_only", { fileName: "b.zip", sizeBytes: 5, photoCount: 0 });
    expect(await repo.settings.backupOverdue()).toBe(false);
    const s = await repo.settings.getSettings();
    expect(s.lastBackupKind).toBe("data_only");
    expect(s.lastFullBackupAt).not.toBe(s.lastBackupAt); // a quick backup does not move the full-backup date
    await repo.settings.recordBackupFailed("full", "no space");
    expect((await repo.settings.getSettings()).lastBackupAt).toBe(s.lastBackupAt);
    expect(await sumRows(env, `SELECT COUNT(*) AS v FROM backup_log WHERE result = 'failed'`)).toBe(1);
    await repo.settings.updateSettings({ backupInterval: "weekly" });
    clock.advance(8 * 86_400_000);
    expect(await repo.settings.backupOverdue()).toBe(true);
  });
});
