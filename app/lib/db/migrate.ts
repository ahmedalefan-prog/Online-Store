import { DomainError } from "../domain/errors";
import { splitStatements, type SqlDriver } from "./driver";
import { MIGRATIONS } from "./migrations";

export type Migration = { version: number; name: string; sql: string; /** Optional data transform run after the SQL, inside the same transaction. */ up?: (tx: SqlDriver) => Promise<void> };

export const latestVersion = (migrations: Migration[] = MIGRATIONS) => migrations.reduce((m, x) => Math.max(m, x.version), 0);

/** FNV-1a over the whitespace-normalised SQL: detects an edited, already-applied migration (protected contract). */
export function checksum(sql: string): string {
  let h = 0x811c9dc5;
  for (const ch of sql.replace(/\s+/g, " ").trim()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const ENSURE = `CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL
)`;

export async function currentVersion(db: SqlDriver): Promise<number> {
  const t = await db.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'`);
  if (!t.length) return 0;
  const r = await db.query<{ v: number | null }>(`SELECT MAX(version) AS v FROM schema_version`);
  return r[0]?.v ?? 0;
}

export type MigrateOptions = { migrations?: Migration[]; /** apply up to and including this version */ to?: number; now?: () => Date };

/**
 * Applies the pending migrations in ONE transaction (all or nothing). Refuses a database newer than the app
 * (`schema_too_new`, ADR-003: install the newer APK) and an edited applied migration (`migration_edited`).
 */
export async function migrate(db: SqlDriver, opts: MigrateOptions = {}): Promise<{ from: number; to: number; applied: number[] }> {
  const list = (opts.migrations ?? MIGRATIONS).slice().sort((a, b) => a.version - b.version);
  list.forEach((m, i) => {
    if (m.version !== i + 1) throw new DomainError("migration_gap", `Migrations must be numbered 1..N without gaps (found ${m.version} at position ${i + 1})`);
  });
  const target = opts.to ?? latestVersion(list);
  const now = opts.now ?? (() => new Date());
  return db.transaction(async (tx) => {
    await tx.exec(ENSURE);
    const rows = await tx.query<{ version: number; checksum: string }>(`SELECT version, checksum FROM schema_version ORDER BY version`);
    const from = rows.reduce((m, r) => Math.max(m, r.version), 0);
    if (from > latestVersion(list)) throw new DomainError("schema_too_new", "The database was created by a newer app version", { dbVersion: from, appVersion: latestVersion(list) });
    for (const r of rows) {
      const m = list.find((x) => x.version === r.version);
      if (m && checksum(m.sql) !== r.checksum) throw new DomainError("migration_edited", `Migration ${r.version} was edited after it was applied`, { version: r.version });
    }
    const applied: number[] = [];
    for (const m of list) {
      if (m.version <= from || m.version > target) continue;
      for (const stmt of splitStatements(m.sql)) await tx.exec(stmt);
      if (m.up) await m.up(tx);
      await tx.exec(`INSERT INTO schema_version (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)`, [m.version, m.name, checksum(m.sql), now().toISOString()]);
      applied.push(m.version);
    }
    return { from, to: Math.max(from, ...applied), applied };
  });
}
