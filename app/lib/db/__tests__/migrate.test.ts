import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DomainError } from "../../domain/errors";
import { splitStatements } from "../driver";
import { checksum, currentVersion, latestVersion, migrate, type Migration } from "../migrate";
import { MIGRATIONS } from "../migrations";
import { loadSqlJs, openSqlJs } from "../sqljsDriver";
import { makeEnv } from "./helpers";

const dir = join(__dirname, "..", "migrations");

describe("migrations", () => {
  it("from empty: every table of the data model exists, schema_version recorded", async () => {
    await loadSqlJs();
    const db = await openSqlJs();
    const r = await migrate(db);
    expect(r).toMatchObject({ from: 0, to: latestVersion(), applied: [1] });
    expect(await currentVersion(db)).toBe(1);
    const names = (await db.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)).map((x) => x.name);
    for (const t of ["settings", "size_system", "category", "product", "product_photo", "variant", "stock_movement", "customer", "supplier", "orders", "order_line", "payment", "installment", "customer_reminder", "returns", "return_line", "purchase", "purchase_line", "expense_category", "expense", "day_close", "backup_log", "app_log", "draft", "device_local", "schema_version"])
      expect(names, t).toContain(t);
    expect((await db.query(`SELECT * FROM settings`)).length).toBe(1);
    expect((await db.query(`SELECT * FROM device_local`)).length).toBe(1);
    expect(await db.query(`PRAGMA foreign_keys`)).toEqual([{ foreign_keys: 1 }]);
  });
  it("is idempotent", async () => {
    const env = await makeEnv();
    expect((await migrate(env.db)).applied).toEqual([]);
  });
  it("the .sql files and the generated index.ts are in sync (run `npm run gen:migrations`)", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    expect(files.length).toBe(MIGRATIONS.length);
    for (const [i, f] of files.entries()) expect(MIGRATIONS[i].sql).toBe(readFileSync(join(dir, f), "utf8"));
  });
  it("money columns are INTEGER, no floating point types anywhere", () => {
    const sql = MIGRATIONS.map((m) => m.sql).join("\n");
    expect(sql).not.toMatch(/\b(REAL|FLOAT|DOUBLE|NUMERIC|DECIMAL)\b/i);
  });
  it("refuses a database newer than the app", async () => {
    const env = await makeEnv();
    await env.db.exec(`INSERT INTO schema_version (version, name, checksum, applied_at) VALUES (2, 'future', 'x', 'now')`);
    await expect(migrate(env.db)).rejects.toMatchObject({ code: "schema_too_new" });
  });
  it("detects an edited, already applied migration (append-only contract)", async () => {
    const env = await makeEnv();
    const edited: Migration[] = [{ ...MIGRATIONS[0], sql: MIGRATIONS[0].sql + "\n-- sneaky" + "\nCREATE TABLE x (a INTEGER);" }];
    await expect(migrate(env.db, { migrations: edited })).rejects.toMatchObject({ code: "migration_edited" });
  });
  const m2: Migration = { version: 2, name: "add_flag", sql: `ALTER TABLE customer ADD COLUMN vip INTEGER NOT NULL DEFAULT 0;\nCREATE INDEX idx_customer_vip ON customer (vip);`, up: async (tx) => { await tx.exec(`UPDATE customer SET vip = 1 WHERE credit_balance > 0`); } };
  it("N-1 -> N: data survives, new column back-filled, integrity holds", async () => {
    const env = await makeEnv({ seed: true });
    const before = await env.db.query(`SELECT COUNT(*) AS n FROM orders`);
    const r = await migrate(env.db, { migrations: [...MIGRATIONS, m2] });
    expect(r).toMatchObject({ from: 1, to: 2, applied: [2] });
    expect(await env.db.query(`SELECT COUNT(*) AS n FROM orders`)).toEqual(before);
    expect((await env.db.query(`SELECT vip FROM customer LIMIT 1`)).length).toBe(1);
    expect(await env.repo.stock.checkStockIntegrity()).toEqual([]);
  });
  it("a failing migration rolls back completely", async () => {
    const env = await makeEnv({ seed: true });
    const bad: Migration = { version: 2, name: "bad", sql: `ALTER TABLE customer ADD COLUMN oops INTEGER;\nINSERT INTO no_such_table VALUES (1);` };
    await expect(migrate(env.db, { migrations: [...MIGRATIONS, bad] })).rejects.toThrow();
    expect(await currentVersion(env.db)).toBe(1);
    await expect(env.db.query(`SELECT oops FROM customer`)).rejects.toThrow();
  });
  it("gaps in numbering are rejected; checksum ignores whitespace only", async () => {
    const env = await makeEnv({ empty: true });
    await expect(migrate(env.db, { migrations: [{ ...MIGRATIONS[0], version: 2 }] })).rejects.toBeInstanceOf(DomainError);
    expect(checksum("a  b\n c")).toBe(checksum("a b c"));
    expect(checksum("a b c")).not.toBe(checksum("a b d"));
  });
  it("statement splitter keeps CREATE TRIGGER bodies whole", () => {
    const parts = splitStatements(`-- c\nCREATE TABLE a (x INTEGER);\nCREATE TRIGGER t BEFORE UPDATE ON a\nBEGIN\n  SELECT RAISE(ABORT, 'no');\nEND;\nCREATE INDEX i ON a (x);`);
    expect(parts.length).toBe(3);
    expect(parts[1]).toMatch(/^CREATE TRIGGER t[\s\S]*END$/);
  });
});

describe("static rules", () => {
  it("no DELETE in repository code except the allow-list (nothing is ever deleted)", () => {
    const repoDir = join(__dirname, "..", "repositories");
    const allowed: Record<string, RegExp[]> = {
      "settings.ts": [/DELETE FROM app_log/, /DELETE FROM draft/],
      "orders.ts": [/DELETE FROM installment/, /DELETE FROM order_line/],
    };
    for (const f of readdirSync(repoDir)) {
      const src = readFileSync(join(repoDir, f), "utf8");
      for (const m of src.matchAll(/DELETE FROM [a-z_]+/g)) expect(allowed[f]?.some((re) => re.test(m[0])), `${f}: ${m[0]}`).toBe(true);
    }
  });
  it("app code makes no network requests", () => {
    for (const d of ["repositories", ".", "../domain"]) {
      const p = join(__dirname, "..", d);
      for (const f of readdirSync(p).filter((x) => x.endsWith(".ts"))) expect(readFileSync(join(p, f), "utf8"), f).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket/);
    }
  });
});
