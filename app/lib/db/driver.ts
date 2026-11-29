/**
 * The contract both platforms implement (ADR-002/003):
 *  - Node tests and the web/preview build: `sqljsDriver.ts` (sql.js)
 *  - Android: `app/lib/native/sqlite-driver.ts` over @capacitor-community/sqlite
 *
 * Rules every implementation must follow:
 *  - `params` bind to `?` placeholders; `undefined` -> NULL, booleans -> 0/1.
 *  - `exec` without params may contain several statements; with params exactly one.
 *  - `transaction(fn)` runs fn inside BEGIN/COMMIT (ROLLBACK when fn throws) and passes a driver bound to that
 *    transaction. Calling `tx.transaction` again nests with a SAVEPOINT. Transactions are serialised: while one is
 *    open, calls on the ROOT driver wait; code inside `fn` must use the `tx` it was given, never the root driver.
 *  - SQL stays within SQLite 3.35 features (no STRICT tables, no RETURNING).
 */
export interface SqlDriver {
  exec(sql: string, params?: unknown[]): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Binds a JS value to what SQLite accepts. */
export function toSqlValue(v: unknown): string | number | null | Uint8Array {
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number" || typeof v === "string" || v instanceof Uint8Array) return v;
  if (typeof v === "bigint") return Number(v);
  throw new TypeError(`Unsupported SQL parameter type: ${typeof v}`);
}

/** Tiny FIFO mutex both drivers can use to serialise transactions on one connection. */
export class Mutex {
  private tail: Promise<void> = Promise.resolve();
  async run<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((r) => (release = r));
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

/** Splits a migration/script into single statements. Handles `CREATE TRIGGER ... BEGIN ... END;` (inner semicolons). Do not put `;` inside comments or string literals. */
export function splitStatements(sql: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    const s = cur.join("\n").trim();
    if (s) out.push(s);
    cur = [];
  };
  for (const raw of sql.split(/\r?\n/)) {
    const line = raw.trim();
    if (!cur.length && (line === "" || line.startsWith("--"))) continue;
    cur.push(raw);
    const stmt = cur.join(" ").trim();
    if (/^create\s+(temp\s+|temporary\s+)?trigger\b/i.test(stmt)) {
      if (/^end\s*;$/i.test(line)) flush();
    } else if (line.endsWith(";")) flush();
  }
  flush();
  return out.map((s) => s.replace(/;\s*$/, ""));
}
