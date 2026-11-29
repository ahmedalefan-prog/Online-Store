import { describe, expect, it } from "vitest";
import * as domain from "../../domain";
import { prepareDatabase } from "../open";
import { requireReason } from "../repositories/stock";
import { openSqlJs } from "../sqljsDriver";
import { basics, makeEnv } from "./helpers";

describe("small helpers and CRUD paths", () => {
  it("domain helpers", () => {
    expect(domain.cashDifference(2_640_000, 2_690_000)).toBe(-50_000);
    expect(domain.diffDaysIso("2026-12-01", "2026-11-29")).toBe(2);
    expect(domain.effectivePrice(100, null)).toBe(100);
    expect(domain.effectivePrice(100, 80)).toBe(80);
    expect(domain.isValidIsoDate("2026-02-30")).toBe(false);
    expect(domain.isValidIsoDate("2026-02-28")).toBe(true);
  });
  it("customers: update, reminder log, count; suppliers: read, update", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.parties.updateCustomer(b.cust.id, { name: "مریم حسینی‌نژاد", city: "کرج", phone: "09351112233" });
    const c = (await repo.parties.getCustomer(b.cust.id))!;
    expect(c).toMatchObject({ name: "مریم حسینی‌نژاد", city: "کرج", phone: "09351112233" });
    const other = await repo.parties.addCustomer("دیگری", "09121234567");
    await expect(repo.parties.updateCustomer(other.id, { phone: "09351112233" })).rejects.toMatchObject({ code: "phone_taken", details: { existingId: b.cust.id } });
    await expect(repo.parties.updateCustomer("nope", { name: "x" })).rejects.toMatchObject({ code: "customer_not_found" });
    await expect(repo.parties.updateCustomer(other.id, { name: " " })).rejects.toMatchObject({ code: "name_required" });
    await repo.parties.updateCustomer(other.id, { phone: "" });
    expect((await repo.parties.getCustomer(other.id))!.phone).toBeUndefined();
    expect(await repo.parties.customerCount()).toBe(2);
    await repo.parties.markReminder(b.cust.id);
    expect((await repo.parties.getCustomer(b.cust.id))!.reminders).toEqual(["2026-11-29"]);
    await repo.parties.saveSupplier({ id: b.sup, name: "آراز ۲", focus: "مانتو", city: "تهران" });
    expect(await repo.parties.getSupplier(b.sup)).toMatchObject({ name: "آراز ۲", focus: "مانتو", city: "تهران" });
    expect(await repo.parties.getSupplier("nope")).toBeNull();
  });
  it("variants: archive, barcode change with uniqueness", async () => {
    const env = await makeEnv();
    const { repo } = env;
    const b = await basics(env);
    await repo.catalog.saveProduct({ id: b.pid, name: "پیراهن", categoryId: b.cat, price: 1, variants: [{ id: b.S.id, size: "S", color: "مشکی", barcode: "9990001" }] });
    expect((await repo.catalog.getVariant(b.S.id))!.barcode).toBe("9990001");
    await expect(repo.catalog.saveProduct({ id: b.pid, name: "پیراهن", categoryId: b.cat, price: 1, variants: [{ id: b.S.id, size: "S", color: "مشکی", barcode: b.M.barcode }] })).rejects.toMatchObject({ code: "barcode_taken" });
    await repo.catalog.archiveVariant(b.L.id, true);
    expect((await repo.catalog.getVariant(b.L.id))!.archived).toBe(true);
    await expect(repo.orders.createOrder({ customerId: null, source: "walkin", lines: [{ variantId: b.L.id, qty: 1 }], confirmOversell: true })).rejects.toMatchObject({ code: "archived_item" });
  });
  it("day closes list, reason helper, prepareDatabase, driver export/close", async () => {
    const env = await makeEnv();
    await env.repo.reports.closeDay({ counted: 0, openingCash: 0 });
    expect((await env.repo.reports.listDayCloses()).map((d) => d.date)).toEqual(["2026-11-29"]);
    expect(() => requireReason("  ")).toThrow();
    expect(requireReason(" ok ")).toBe("ok");
    const file = env.db.export();
    const again = await openSqlJs({ data: file });
    const repo = await prepareDatabase(again, { pinIterations: 1000 });
    expect((await repo.reports.listDayCloses()).length).toBe(1);
    expect(await again.query(`PRAGMA foreign_keys`)).toEqual([{ foreign_keys: 1 }]);
    await again.close();
    await env.db.close();
  });
  it("transactions nest (savepoints) and a driver-level rollback leaves no trace", async () => {
    const env = await makeEnv();
    await env.db.transaction(async (tx) => {
      await tx.exec(`INSERT INTO app_log (id, at, level, message) VALUES ('a', 'z', 'info', 'one')`);
      await expect(tx.transaction(async (t2) => { await t2.exec(`INSERT INTO app_log (id, at, level, message) VALUES ('b', 'z', 'info', 'two')`); throw new Error("inner"); })).rejects.toThrow("inner");
    });
    expect((await env.db.query<{ id: string }>(`SELECT id FROM app_log`)).map((r) => r.id)).toEqual(["a"]);
    await expect(env.db.transaction(async (tx) => { await tx.exec(`INSERT INTO app_log (id, at, level, message) VALUES ('c', 'z', 'info', 'x')`); throw new Error("boom"); })).rejects.toThrow("boom");
    expect((await env.db.query(`SELECT id FROM app_log WHERE id = 'c'`)).length).toBe(0);
    // two concurrent transactions are serialised, not interleaved
    const order: string[] = [];
    await Promise.all([1, 2].map((n) => env.db.transaction(async (tx) => { order.push(`s${n}`); await tx.query(`SELECT 1`); await new Promise((r) => setTimeout(r, 5)); order.push(`e${n}`); })));
    expect(order).toEqual(["s1", "e1", "s2", "e2"]);
  });
});
