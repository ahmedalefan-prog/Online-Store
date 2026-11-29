import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { Mutex, toSqlValue, type SqlDriver } from "./driver";

export type OpenOptions = {
  /** An existing database file (from `export()`), or omit for an empty in-memory database. */
  data?: Uint8Array;
  /** Where the browser build finds `sql-wasm.wasm`. Node needs nothing. */
  locateFile?: (file: string) => string;
  /** Reuse an initialised sql.js module (tests open many databases). */
  sqlJs?: SqlJsStatic;
};

let shared: Promise<SqlJsStatic> | null = null;
export function loadSqlJs(locateFile?: (f: string) => string): Promise<SqlJsStatic> {
  shared ??= initSqlJs(locateFile ? { locateFile } : undefined);
  return shared;
}

class SqlJsTx implements SqlDriver {
  private depth = 0;
  constructor(protected readonly db: Database) {}
  async exec(sql: string, params?: unknown[]) {
    if (params && params.length) this.db.run(sql, params.map(toSqlValue));
    else this.db.exec(sql);
  }
  async query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    try {
      if (params && params.length) stmt.bind(params.map(toSqlValue));
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  }
  async transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T> {
    const name = `sp_${++this.depth}`;
    this.db.exec(`SAVEPOINT ${name}`);
    try {
      const r = await fn(this);
      this.db.exec(`RELEASE ${name}`);
      return r;
    } catch (e) {
      this.db.exec(`ROLLBACK TO ${name}`);
      this.db.exec(`RELEASE ${name}`);
      throw e;
    } finally {
      this.depth--;
    }
  }
  async close() {
    throw new Error("Cannot close a transaction handle");
  }
}

/** sql.js (SQLite compiled to WASM) behind the `SqlDriver` contract. */
export class SqlJsDriver implements SqlDriver {
  private readonly lock = new Mutex();
  private readonly inner: SqlJsTx;
  private constructor(private readonly db: Database) {
    this.inner = new SqlJsTx(db);
  }
  static async open(opts: OpenOptions = {}): Promise<SqlJsDriver> {
    const SQL = opts.sqlJs ?? (await loadSqlJs(opts.locateFile));
    const db = new SQL.Database(opts.data);
    db.exec("PRAGMA foreign_keys = ON");
    return new SqlJsDriver(db);
  }
  exec(sql: string, params?: unknown[]) {
    return this.lock.run(() => this.inner.exec(sql, params));
  }
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
    return this.lock.run(() => this.inner.query<T>(sql, params));
  }
  transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T> {
    return this.lock.run(async () => {
      this.db.exec("BEGIN IMMEDIATE");
      try {
        const r = await fn(this.inner);
        this.db.exec("COMMIT");
        return r;
      } catch (e) {
        try {
          this.db.exec("ROLLBACK");
        } catch {
          /* already rolled back */
        }
        throw e;
      }
    });
  }
  /** The whole database as a file (the web build persists this itself). */
  export(): Uint8Array {
    const data = this.db.export();
    this.db.exec("PRAGMA foreign_keys = ON"); // sql.js resets pragmas on export
    return data;
  }
  async close() {
    this.db.close();
  }
}
export const openSqlJs = (opts?: OpenOptions) => SqlJsDriver.open(opts);
