import { isNative } from "./platform";

// TODO(phase5): once app/lib/db/driver.ts exists (backend developer), replace this local declaration with
// `import type { SqlDriver } from "@/lib/db/driver";` and delete the interface below. Shape must stay identical.
export interface SqlDriver {
  exec(sql: string, params?: unknown[]): Promise<void>;
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * The plugin appends "SQLite.db" to the name, so the file on the phone is databases/boutiqueSQLite.db.
 * (Passing "boutique.db" would not give a file called boutique.db either.)
 */
export const DB_NAME = "boutique";
const DB_VERSION = 1; // plugin-level version only; our own migrations (ADR-003) own the schema version

type Cap = typeof import("@capacitor-community/sqlite").CapacitorSQLite;

function bind(params?: unknown[]): unknown[] {
  if (!params) return [];
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    if (p instanceof Uint8Array) throw new Error("BLOB parameters are not supported by the SQLite driver");
    return p;
  });
}

/** True when the statement returns rows (SELECT, PRAGMA reads, WITH ... SELECT). */
const returnsRows = (sql: string) => /^\s*(select|with|pragma|values)\b/i.test(sql);

class NativeSqlDriver implements SqlDriver {
  private chain: Promise<unknown> = Promise.resolve();
  private spCounter = 0;
  private closed = false;

  constructor(private readonly cap: Cap) {}

  /** The plugin has one connection, so top-level calls run one at a time (a transaction holds the line until commit). */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async rawExec(sql: string, params?: unknown[]): Promise<void> {
    if (this.closed) throw new Error("database is closed");
    const database = DB_NAME;
    if (params && params.length > 0) {
      await this.cap.run({ database, statement: sql, values: bind(params), transaction: false, returnMode: "no" });
    } else if (returnsRows(sql)) {
      await this.cap.query({ database, statement: sql, values: [] });
    } else {
      // Multi-statement scripts (migrations) go through execute(); transactions are managed by this driver, never by the plugin.
      await this.cap.execute({ database, statements: sql, transaction: false });
    }
  }

  private async rawQuery<T>(sql: string, params?: unknown[]): Promise<T[]> {
    if (this.closed) throw new Error("database is closed");
    const r = await this.cap.query({ database: DB_NAME, statement: sql, values: bind(params) });
    return (r.values ?? []) as T[];
  }

  private view(inTx: boolean): SqlDriver {
    return {
      exec: (sql, params) => this.rawExec(sql, params),
      query: <T,>(sql: string, params?: unknown[]) => this.rawQuery<T>(sql, params),
      // Nested transaction inside a transaction = SAVEPOINT.
      transaction: async <T,>(fn: (tx: SqlDriver) => Promise<T>) => {
        if (!inTx) throw new Error("unreachable");
        const sp = `sp_${++this.spCounter}`;
        await this.rawExec(`SAVEPOINT ${sp}`);
        try {
          const out = await fn(this.view(true));
          await this.rawExec(`RELEASE ${sp}`);
          return out;
        } catch (e) {
          await this.rawExec(`ROLLBACK TO ${sp}`).catch(() => undefined);
          await this.rawExec(`RELEASE ${sp}`).catch(() => undefined);
          throw e;
        }
      },
      close: async () => { throw new Error("close() is not allowed inside a transaction"); },
    };
  }

  exec(sql: string, params?: unknown[]): Promise<void> {
    return this.serial(() => this.rawExec(sql, params));
  }

  query<T>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.serial(() => this.rawQuery<T>(sql, params));
  }

  /** Atomic: commits when fn resolves, rolls back when it throws. Do not call top-level db.exec/query from inside fn (use tx). */
  transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T> {
    return this.serial(async () => {
      await this.cap.beginTransaction({ database: DB_NAME });
      try {
        const out = await fn(this.view(true));
        await this.cap.commitTransaction({ database: DB_NAME });
        return out;
      } catch (e) {
        try { await this.cap.rollbackTransaction({ database: DB_NAME }); } catch { /* already rolled back */ }
        throw e;
      }
    });
  }

  close(): Promise<void> {
    return this.serial(async () => {
      if (this.closed) return;
      this.closed = true;
      try { await this.cap.close({ database: DB_NAME }); } finally {
        try { await this.cap.closeConnection({ database: DB_NAME }); } catch { /* ignore */ }
      }
    });
  }

  /** Pragmas of ADR-002. Failures are reported, not fatal (the plugin may already be in WAL). */
  async applyPragmas(): Promise<{ journalMode: string; synchronous: string; sqliteVersion: string }> {
    for (const p of ["PRAGMA journal_mode=WAL", "PRAGMA synchronous=FULL", "PRAGMA foreign_keys=ON"]) {
      try { await this.rawQuery(p); } catch { /* logged below through the read-back */ }
    }
    const one = async (sql: string, key: string) => {
      try { const r = await this.rawQuery<Record<string, unknown>>(sql); return String(r[0]?.[key] ?? "?"); } catch { return "?"; }
    };
    return {
      journalMode: await one("PRAGMA journal_mode", "journal_mode"),
      synchronous: await one("PRAGMA synchronous", "synchronous"),
      sqliteVersion: await one("select sqlite_version() as v", "v"),
    };
  }
}

/** Last pragma read-back (first device test: log this, ADR-002 says the plugin defaults are UNVERIFIED). */
export let lastPragmaReport: { journalMode: string; synchronous: string; sqliteVersion: string } | null = null;

export async function openNativeDatabase(): Promise<SqlDriver> {
  const { CapacitorSQLite } = await import("@capacitor-community/sqlite");
  try {
    await CapacitorSQLite.createConnection({ database: DB_NAME, version: DB_VERSION, encrypted: false, mode: "no-encryption", readonly: false });
  } catch (e) {
    // Re-opening after a WebView reload: the native side may still hold the connection.
    if (!/already exist/i.test(e instanceof Error ? e.message : String(e))) throw e;
  }
  await CapacitorSQLite.open({ database: DB_NAME, readonly: false });
  const drv = new NativeSqlDriver(CapacitorSQLite);
  lastPragmaReport = await drv.applyPragmas();
  return drv;
}

type WebFactory = () => Promise<SqlDriver>;
let webFactory: WebFactory | null = null;

/** The backend registers its sql.js driver here (web preview, Playwright, Vitest). */
export function setWebDriverFactory(f: WebFactory): void {
  webFactory = f;
}

/** Native: @capacitor-community/sqlite. Web: whatever setWebDriverFactory() registered (sql.js). */
export async function openDatabase(): Promise<SqlDriver> {
  if (isNative()) return openNativeDatabase();
  if (!webFactory) throw new Error("No web SQL driver registered: call setWebDriverFactory() first");
  return webFactory();
}
