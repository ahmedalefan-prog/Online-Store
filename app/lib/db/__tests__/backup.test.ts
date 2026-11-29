import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { BACKUP_TABLES, MemoryPhotoStore, buildBackup, finishPendingRestore, restoreBackup, sha256Hex, validateBackup, type Manifest } from "../backup";
import { MIGRATIONS } from "../migrations";
import type { Migration } from "../migrate";
import { basics, makeEnv, type TestEnv } from "./helpers";

const jpg = (n: number) => Uint8Array.from({ length: 64 }, (_, i) => (i * n) % 251);

/** A small shop with orders, a payment, installments, a return, a purchase, an expense, a closed day, photos and a PIN. */
async function populated(opts: { photos?: boolean } = {}) {
  const env = await makeEnv({ now: "2026-11-20T08:00:00.000Z" });
  const { repo, clock } = env;
  const b = await basics(env);
  await repo.settings.updateSettings({ shopName: "Boutique Yas", shopPhone: "021" });
  const n = await repo.orders.createOrder({ customerId: b.cust.id, source: "whatsapp", lines: [{ variantId: b.S.id, qty: 3 }], payments: [{ method: "cash", amount: 500_000 }] });
  await repo.orders.deliverOrder(n);
  await repo.orders.setInstallments(n, [{ due: "2026-12-20", amount: 1_000_000 }, { due: "2027-01-20", amount: 1_500_000 }]);
  await repo.returns.recordReturn(n, { kind: "return", lines: [{ variantId: b.S.id, qty: 1, restock: true }], refundMethod: "cash" });
  await repo.purchases.receivePurchase([{ variantId: b.M.id, qty: 4, unitCost: 650_000 }], 30_000, { supplierId: b.sup });
  await repo.expenses.addExpense({ category: "اجاره", amount: 100_000, method: "cash" });
  await repo.orders.createOrder({ customerId: b.cust.id, source: "telegram", lines: [{ variantId: b.M.id, qty: 1 }] });
  await repo.reports.closeDay({ counted: 400_000, openingCash: 0, note: "x" }).catch(() => undefined);
  clock.advance(86_400_000);
  await repo.deviceLocal.setPin("2468");
  await repo.deviceLocal.setPrinterId("00:11:22:33:44:55");
  const photos = new MemoryPhotoStore();
  if (opts.photos !== false) {
    await repo.catalog.addPhoto({ id: "ph-main", productId: b.pid });
    await repo.catalog.addPhoto({ id: "ph-black", productId: b.pid, colour: "مشکی" });
    await photos.write("ph-main", jpg(3));
    await photos.write("ph-main_t", jpg(4));
    await photos.write("ph-black", jpg(5));
  }
  return { env, b, photos };
}
const tableDump = async (env: TestEnv) => {
  const out: Record<string, string> = {};
  for (const t of [...BACKUP_TABLES, "app_log"]) {
    const rows = await env.db.query<Record<string, unknown>>(`SELECT * FROM ${t} ORDER BY rowid`);
    // a restore stamps the backup bookkeeping of settings on purpose; everything else must be identical
    out[t] = JSON.stringify(t === "settings" ? rows.map(({ last_backup_at, last_backup_kind, last_full_backup_at, ...rest }) => (void last_backup_at, void last_backup_kind, void last_full_backup_at, rest)) : rows);
  }
  return out;
};
async function freshTarget(): Promise<TestEnv> {
  return makeEnv({ now: "2026-12-05T08:00:00.000Z" });
}

describe("backup round trip (ADR-004)", () => {
  it("full: zip with manifest, NDJSON per table, photos; restore into an empty database reproduces every table", async () => {
    const { env, photos } = await populated();
    const built = await buildBackup(env.repo.ctx, "full", photos, { appVersion: "1.0.0" });
    expect(built.manifest).toMatchObject({ format: "online-store-backup", format_version: 1, kind: "full", schema_version: 1, app_version: "1.0.0", shop_name: "Boutique Yas", photos: { count: 2 } });
    expect(built.fileName).toBe("boutique-yas-full-2026-11-21-1130.zip");
    expect(built.manifest.created_solar).toBe("1405/08/30");
    expect(built.manifest.counts).toMatchObject({ orders: 2, product_photo: 2, day_close: 1 });
    const zip = unzipSync(built.bytes);
    expect(Object.keys(zip)).toEqual(expect.arrayContaining(["manifest.json", "data/orders.0001.ndjson", "photos/ph-main.jpg", "photos/ph-main_t.jpg", "photos/ph-black.jpg"]));
    expect(Object.keys(zip).some((p) => /device_local|draft|schema_version/.test(p))).toBe(false);
    for (const [path, h] of Object.entries(built.manifest.files)) expect(h).toBe(`sha256:${await sha256Hex(zip[path])}`);
    expect(strFromU8(zip["data/orders.0001.ndjson"]).trim().split("\n").length).toBe(2);

    const target = await freshTarget();
    const tphotos = new MemoryPhotoStore();
    const res = await restoreBackup(target.db, built.bytes, tphotos, { now: () => new Date(target.clock.t) });
    expect(res).toMatchObject({ kind: "full", absentPhotos: 0, writtenPhotos: 3, hadData: false });
    expect(await tableDump(target)).toEqual(await tableDump(env));
    expect([...tphotos.files.keys()].sort()).toEqual(["ph-black", "ph-main", "ph-main_t"]);
    expect(await tphotos.read("ph-main")).toEqual(jpg(3));
    expect(await target.repo.stock.checkStockIntegrity()).toEqual([]);
    expect(await target.repo.stock.checkOrderIntegrity()).toEqual([]);
    expect(await target.db.query(`PRAGMA foreign_key_check`)).toEqual([]);
    // the restored data is covered up to the file's date; flags
    const s = await target.repo.settings.getSettings();
    expect(s).toMatchObject({ lastBackupKind: "full", lastBackupAt: new Date(built.manifest.created_at).toISOString(), lastFullBackupAt: new Date(built.manifest.created_at).toISOString() });
    expect((await target.repo.deviceLocal.getDeviceLocal()).restorePending).toBe(false);
  });

  it("data_only: no photos in the file, ALL product_photo rows kept", async () => {
    const { env, photos } = await populated();
    const built = await buildBackup(env.repo.ctx, "data_only", photos);
    expect(built.manifest).toMatchObject({ kind: "data_only", photos: { count: 0, bytes: 0 }, counts: { product_photo: 2 } });
    expect(built.fileName).toBe("boutique-yas-data-2026-11-21-1130.zip");
    expect(Object.keys(unzipSync(built.bytes)).some((p) => p.startsWith("photos/"))).toBe(false);
    expect(built.bytes.length).toBeLessThan((await buildBackup(env.repo.ctx, "full", photos)).bytes.length + 1);
    const target = await freshTarget();
    const tphotos = new MemoryPhotoStore();
    const res = await restoreBackup(target.db, built.bytes, tphotos);
    expect(res).toMatchObject({ kind: "data_only", absentPhotos: 2, writtenPhotos: 0 });
    expect((await target.repo.catalog.listPhotos((await target.repo.catalog.listProducts({}))[0].id)).every((p) => p.absent)).toBe(true);
    const s = await target.repo.settings.getSettings();
    expect(s.lastBackupKind).toBe("data_only");
    expect(s.lastFullBackupAt).toBeNull(); // a quick backup never claims a full one
  });

  it("FR-72: a quick restore keeps photos already on the phone for referenced ids and never deletes a referenced file", async () => {
    const { env, photos } = await populated();
    const quick = await buildBackup(env.repo.ctx, "data_only", photos);
    const target = await freshTarget();
    const tphotos = new MemoryPhotoStore();
    await tphotos.write("ph-main", jpg(3)); // on this phone and referenced by the restored data
    await tphotos.write("ph-main_t", jpg(4));
    await tphotos.write("old-orphan", jpg(9)); // not referenced by any restored row
    await tphotos.write("old-orphan_t", jpg(9));
    const res = await restoreBackup(target.db, quick.bytes, tphotos);
    expect(res.absentPhotos).toBe(1);
    expect(res.deletedOrphans.sort()).toEqual(["old-orphan", "old-orphan_t"]);
    expect([...tphotos.files.keys()].sort()).toEqual(["ph-main", "ph-main_t"]);
    const flags = Object.fromEntries((await target.db.query<{ id: string; absent: number }>(`SELECT id, absent FROM product_photo`)).map((r) => [r.id, r.absent]));
    expect(flags).toEqual({ "ph-main": 0, "ph-black": 1 });
    // attaching a photo later clears the flag
    await tphotos.write("ph-black", jpg(5));
    await target.repo.catalog.clearPhotoAbsent("ph-black");
    expect((await target.repo.catalog.listPhotos((await target.repo.catalog.listProducts({}))[0].id)).some((p) => p.absent)).toBe(false);
  });

  it("a referenced photo file is never deleted even when its flag says absent (restore over existing data)", async () => {
    const { env, photos } = await populated();
    const full = await buildBackup(env.repo.ctx, "full", photos);
    const tphotos = new MemoryPhotoStore();
    await tphotos.write("ph-black", jpg(5));
    const res = await restoreBackup(env.db, full.bytes, tphotos); // over the same shop
    expect(res.hadData).toBe(true);
    expect(tphotos.files.has("ph-black")).toBe(true);
    expect(tphotos.files.has("ph-main")).toBe(true);
  });

  it("restore over existing data replaces everything except DEVICE_LOCAL and hands over a data-only safety snapshot", async () => {
    const { env, photos } = await populated();
    const built = await buildBackup(env.repo.ctx, "full", photos);
    const other = await freshTarget();
    const ob = await basics(other);
    await other.repo.orders.createOrder({ customerId: ob.cust.id, source: "walkin", quick: true, lines: [{ variantId: ob.S.id, qty: 1 }], payments: [{ method: "cash", amount: 1_000_000 }] });
    await other.repo.deviceLocal.setPin("1357");
    await other.repo.deviceLocal.setPrinterId("AA:AA");
    await other.repo.deviceLocal.setAppLock(false);
    let snap: Awaited<ReturnType<typeof buildBackup>> | null = null;
    const res = await restoreBackup(other.db, built.bytes, new MemoryPhotoStore(), { onSnapshot: (s) => { snap = s; } });
    expect(res.hadData).toBe(true);
    expect(snap!.manifest.kind).toBe("data_only");
    expect(snap!.manifest.counts.orders).toBe(1); // the OLD data, taken before the replace
    expect(await tableDump(other)).toEqual(await tableDump(env));
    // device-local state survives
    expect(await other.repo.deviceLocal.getDeviceLocal()).toMatchObject({ hasPin: true, printerId: "AA:AA", appLockEnabled: false });
    expect((await other.repo.deviceLocal.verifyPin("1357")).ok).toBe(true);
    expect((await other.repo.deviceLocal.verifyPin("2468")).ok).toBe(false);
    // and the safety snapshot itself restores
    const back = await freshTarget();
    await restoreBackup(back.db, snap!.bytes, new MemoryPhotoStore());
    expect((await back.repo.orders.listOrders({})).length).toBe(1);
  });

  it("SEC-01/05: the PIN, salt, lockout, printer, app-lock and restore marker are NOT in the file in any form", async () => {
    const { env, photos } = await populated();
    const hash = (await env.db.query<{ privacy_pin_hash: string; privacy_pin_salt: string }>(`SELECT * FROM device_local`))[0];
    const built = await buildBackup(env.repo.ctx, "full", photos);
    const all = Object.values(unzipSync(built.bytes)).map((b) => strFromU8(b, true)).join("\n");
    expect(all).not.toContain(hash.privacy_pin_hash);
    expect(all).not.toContain(hash.privacy_pin_salt);
    expect(all).not.toContain("00:11:22:33:44:55");
    expect(all).not.toMatch(/pin_failures|setup_complete|app_lock_enabled|restore_pending/);
  });

  it("first-run restore: setup_complete stays false, the route resumes at the PIN step", async () => {
    const { env, photos } = await populated();
    const built = await buildBackup(env.repo.ctx, "data_only", photos);
    const fresh = await freshTarget();
    expect(await fresh.repo.deviceLocal.startupRoute()).toBe("setup");
    await restoreBackup(fresh.db, built.bytes, new MemoryPhotoStore());
    expect((await fresh.repo.deviceLocal.getDeviceLocal())).toMatchObject({ setupComplete: false, hasPin: false, restorePending: false });
    expect(await fresh.repo.deviceLocal.startupRoute()).toBe("setup_pin");
    await fresh.repo.deviceLocal.setPin("1111");
    await fresh.repo.deviceLocal.setSetupComplete(true);
    expect(await fresh.repo.deviceLocal.startupRoute()).toBe("home");
    // killed after the commit: the marker routes to finishing the restore first
    await fresh.repo.deviceLocal.setSetupComplete(false);
    await fresh.repo.deviceLocal.setRestorePending(true);
    expect(await fresh.repo.deviceLocal.startupRoute()).toBe("finish_restore");
    const tphotos = new MemoryPhotoStore();
    await tphotos.write("stray", jpg(1));
    expect(await finishPendingRestore(fresh.db, tphotos)).toEqual(["stray"]);
    expect((await fresh.repo.deviceLocal.getDeviceLocal()).restorePending).toBe(false);
  });
});

describe("validation: refuse before touching any data (SEC-09)", () => {
  async function file() {
    const { env, photos } = await populated();
    const built = await buildBackup(env.repo.ctx, "full", photos);
    return { built, photos, env };
  }
  const rewrite = (bytes: Uint8Array, edit: (zip: Record<string, Uint8Array>) => void) => {
    const z = unzipSync(bytes);
    edit(z);
    return zipSync(Object.fromEntries(Object.entries(z).map(([k, v]) => [k, v])));
  };
  const withManifest = (bytes: Uint8Array, patch: Partial<Record<keyof Manifest, unknown>>) => rewrite(bytes, (z) => { z["manifest.json"] = strToU8(JSON.stringify({ ...JSON.parse(strFromU8(z["manifest.json"])), ...patch })); });

  async function expectRefused(bytes: Uint8Array, code: string) {
    const target = await freshTarget();
    const b = await basics(target);
    const before = await tableDump(target);
    await expect(restoreBackup(target.db, bytes, new MemoryPhotoStore())).rejects.toMatchObject({ code });
    expect(await tableDump(target)).toEqual(before); // untouched
    expect(b.pid).toBeTruthy();
  }

  it("a newer format_version is refused", async () => {
    const { built } = await file();
    await expectRefused(withManifest(built.bytes, { format_version: 2 }), "backup_newer_format");
  });
  it("a newer schema_version is refused (update the app first)", async () => {
    const { built } = await file();
    await expectRefused(withManifest(built.bytes, { schema_version: 99 }), "backup_newer_schema");
  });
  it("corrupted content (checksum), missing file, unlisted file, wrong counts, not a zip, no manifest, wrong format", async () => {
    const { built } = await file();
    await expectRefused(rewrite(built.bytes, (z) => { z["data/orders.0001.ndjson"] = strToU8(strFromU8(z["data/orders.0001.ndjson"]).replace("whatsapp", "telegram")); }), "backup_checksum");
    await expectRefused(rewrite(built.bytes, (z) => { delete z["data/orders.0001.ndjson"]; }), "backup_missing_file");
    await expectRefused(rewrite(built.bytes, (z) => { z["extra.txt"] = strToU8("hi"); }), "backup_unlisted_file");
    await expectRefused(withManifest(built.bytes, { counts: { ...built.manifest.counts, orders: 5 } }), "backup_count_mismatch");
    await expectRefused(strToU8("this is not a zip"), "backup_not_zip");
    await expectRefused(rewrite(built.bytes, (z) => { delete z["manifest.json"]; }), "backup_no_manifest");
    await expectRefused(withManifest(built.bytes, { format: "something-else" }), "backup_bad_format");
    await expectRefused(withManifest(built.bytes, { kind: "weird" }), "backup_bad_kind");
  });
  it("kind rules: data_only must have no photos; full must match photos.count; a file without kind is read as full", async () => {
    const { built } = await file();
    await expectRefused(withManifest(built.bytes, { kind: "data_only" }), "backup_unexpected_photos");
    await expectRefused(withManifest(built.bytes, { photos: { count: 7, bytes: 0 } }), "backup_photo_mismatch");
    const noKind = rewrite(built.bytes, (z) => { const m = JSON.parse(strFromU8(z["manifest.json"])); delete m.kind; z["manifest.json"] = strToU8(JSON.stringify(m)); });
    expect((await validateBackup(noKind)).manifest.kind).toBe("full");
  });

  it("FR-68 atomic: a file that breaks a rule INSIDE the transaction leaves the old data intact", async () => {
    const { built } = await file();
    // valid zip and checksums, but a row points to a product that does not exist -> foreign key check fails after the inserts
    const bad = (() => {
      const z = unzipSync(built.bytes);
      const lines = strFromU8(z["data/variant.0001.ndjson"]).trim().split("\n");
      const row = JSON.parse(lines[0]);
      row.product_id = "ghost";
      lines[0] = JSON.stringify(row);
      z["data/variant.0001.ndjson"] = strToU8(lines.join("\n") + "\n");
      const m = JSON.parse(strFromU8(z["manifest.json"])) as Manifest;
      return { z, m };
    })();
    bad.m.files["data/variant.0001.ndjson"] = `sha256:${await sha256Hex(bad.z["data/variant.0001.ndjson"])}`;
    bad.z["manifest.json"] = strToU8(JSON.stringify(bad.m));
    await expectRefused(zipSync(bad.z), "backup_fk_violation");
  });
  it("FR-68 atomic: stock caches that do not match the movements are refused", async () => {
    const { built } = await file();
    const z = unzipSync(built.bytes);
    const lines = strFromU8(z["data/variant.0001.ndjson"]).trim().split("\n");
    const row = JSON.parse(lines[0]);
    row.on_hand += 1;
    lines[0] = JSON.stringify(row);
    z["data/variant.0001.ndjson"] = strToU8(lines.join("\n") + "\n");
    const m = JSON.parse(strFromU8(z["manifest.json"])) as Manifest;
    m.files["data/variant.0001.ndjson"] = `sha256:${await sha256Hex(z["data/variant.0001.ndjson"])}`;
    z["manifest.json"] = strToU8(JSON.stringify(m));
    await expectRefused(zipSync(z), "backup_stock_mismatch");
  });
});

describe("older files are upgraded by the normal migrations", () => {
  const m2: Migration = { version: 2, name: "vip", sql: `ALTER TABLE customer ADD COLUMN vip INTEGER NOT NULL DEFAULT 0;`, up: async (tx) => { await tx.exec(`UPDATE customer SET vip = 1`); } };
  it("a schema-1 file restores into an app at schema 2 (rows inserted at v1, then migration 2 runs)", async () => {
    const { env, photos } = await populated();
    const v1 = await buildBackup(env.repo.ctx, "data_only", photos);
    const target = await freshTarget();
    const { migrate } = await import("../migrate");
    await migrate(target.db, { migrations: [...MIGRATIONS, m2] });
    await restoreBackup(target.db, v1.bytes, new MemoryPhotoStore(), { migrations: [...MIGRATIONS, m2] });
    expect((await target.db.query<{ vip: number }>(`SELECT vip FROM customer`)).every((r) => r.vip === 1)).toBe(true);
    expect((await target.db.query<{ v: number }>(`SELECT MAX(version) AS v FROM schema_version`))[0].v).toBe(2);
    // and a schema-2 file is refused by an app that only knows schema 1
    const v2 = await buildBackup(target.repo.ctx, "data_only", photos, { migrations: [...MIGRATIONS, m2] });
    expect(v2.manifest.schema_version).toBe(2);
    await expect(validateBackup(v2.bytes)).rejects.toMatchObject({ code: "backup_newer_schema" });
  });
});

describe("size and structure", () => {
  it("NDJSON is split in parts of at most 10,000 rows and counts match", async () => {
    const env = await makeEnv();
    await basics(env);
    await env.db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 25000) INSERT INTO app_log (id, at, level, message) SELECT 'l' || i, '2026-01-01T00:00:00.000Z', 'info', 'm' FROM s`);
    await env.db.exec(`WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 12000) INSERT INTO backup_log (id, at, kind, result) SELECT 'b' || i, '2026-01-01T00:00:00.000Z', 'full', 'shared' FROM s`);
    const built = await buildBackup(env.repo.ctx, "data_only", new MemoryPhotoStore());
    const names = Object.keys(unzipSync(built.bytes));
    expect(names.filter((n) => n.startsWith("data/backup_log."))).toEqual(["data/backup_log.0001.ndjson", "data/backup_log.0002.ndjson"]);
    expect(built.manifest.counts).toMatchObject({ backup_log: 12000, app_log: 25000 });
    const parsed = await validateBackup(built.bytes);
    expect(parsed.tables.get("backup_log")!.length).toBe(12000);
  });
});
