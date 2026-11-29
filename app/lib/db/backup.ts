// ADR-004: backup zip = manifest.json + NDJSON per table (+ photos for "full"). Same code builds full files, quick (data_only)
// files and the internal safety snapshots; restore is ONE transaction. File IO for photos goes through `PhotoStore`.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { isoToSolar, tehranDate } from "../domain/dates";
import { DomainError } from "../domain/errors";
import { backupFileName } from "../domain/backupFileName";
import { migrate, latestVersion, currentVersion, type Migration } from "./migrate";
import type { SqlDriver } from "./driver";
import { type Ctx, createCtx, inTx } from "./repositories/shared";
import { checkStockIntegrity } from "./repositories/stock";

export const FORMAT = "online-store-backup";
export const SUPPORTED_FORMAT_VERSION = 1;
export type BackupKind = "full" | "data_only";

/** Photo files live outside SQLite (ADR-005). Ids are `photo_id` and `<photo_id>_t` for thumbnails. */
export interface PhotoStore {
  list(): Promise<string[]>;
  read(id: string): Promise<Uint8Array>;
  write(id: string, bytes: Uint8Array): Promise<void>;
  delete(id: string): Promise<void>;
}
/** In-memory PhotoStore for tests and the web preview. */
export class MemoryPhotoStore implements PhotoStore {
  readonly files = new Map<string, Uint8Array>();
  async list() { return [...this.files.keys()]; }
  async read(id: string) {
    const b = this.files.get(id);
    if (!b) throw new Error(`photo ${id} missing`);
    return b;
  }
  async write(id: string, bytes: Uint8Array) { this.files.set(id, bytes); }
  async delete(id: string) { this.files.delete(id); }
}

/** Tables in the backup, parents before children. `device_local`, `draft` and `schema_version` are never exported. */
export const BACKUP_TABLES = [
  "settings", "size_system", "category", "product", "variant", "product_photo", "stock_movement", "customer", "supplier", "orders", "order_line", "payment",
  "installment", "customer_reminder", "returns", "return_line", "purchase", "purchase_line", "expense_category", "expense", "day_close", "backup_log",
] as const;
const LOG_TABLE = "app_log";
const PART_ROWS = 10_000;
const PAGE_ROWS = 5_000;
const isThumb = (id: string) => id.endsWith("_t");
const baseId = (id: string) => (isThumb(id) ? id.slice(0, -2) : id);

export type Manifest = {
  format: typeof FORMAT; format_version: number; kind: BackupKind; schema_version: number; app_version: string; created_at: number; created_solar: string; shop_name: string;
  counts: Record<string, number>; photos: { count: number; bytes: number }; files: Record<string, string>;
};

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function backupCounts(db: Pick<SqlDriver, "query">): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const t of [...BACKUP_TABLES, LOG_TABLE]) counts[t] = (await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))[0].n;
  return counts;
}

async function exportTable(db: SqlDriver, table: string): Promise<Uint8Array[]> {
  const parts: Uint8Array[] = [];
  let buf: string[] = [];
  let last = 0;
  for (;;) {
    const rows = await db.query<Record<string, unknown>>(`SELECT rowid AS _rid, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ?`, [last, PAGE_ROWS]);
    if (!rows.length) break;
    for (const r of rows) {
      last = r._rid as number;
      const { _rid, ...row } = r;
      void _rid;
      buf.push(JSON.stringify(row));
      if (buf.length >= PART_ROWS) { parts.push(strToU8(buf.join("\n") + "\n")); buf = []; }
    }
    if (rows.length < PAGE_ROWS) break;
  }
  if (buf.length) parts.push(strToU8(buf.join("\n") + "\n"));
  return parts;
}

export type BuiltBackup = { bytes: Uint8Array; manifest: Manifest; fileName: string };
/** Builds a full or data-only backup. The caller shares it and, only when the share sheet hands it to an app, calls `settings.recordBackupShared`. */
export async function buildBackup(ctx: Ctx, kind: BackupKind, photos: PhotoStore, opts: { appVersion?: string; migrations?: Migration[] } = {}): Promise<BuiltBackup> {
  // One read transaction so every table is exported from the same moment.
  return ctx.db.transaction(async (db) => {
    const entries: Zippable = {};
    const files: Record<string, string> = {};
    const put = async (path: string, bytes: Uint8Array, level: 0 | 6) => {
      entries[path] = [bytes, { level }];
      files[path] = `sha256:${await sha256Hex(bytes)}`;
    };
    const counts: Record<string, number> = {};
    for (const t of BACKUP_TABLES) {
      const parts = await exportTable(db, t);
      let n = 0;
      for (const [i, p] of parts.entries()) {
        n += p.reduce((a, b) => a + (b === 10 ? 1 : 0), 0);
        await put(`data/${t}.${String(i + 1).padStart(4, "0")}.ndjson`, p, 6);
      }
      counts[t] = n;
    }
    const logParts = await exportTable(db, LOG_TABLE);
    counts[LOG_TABLE] = logParts.reduce((a, p) => a + p.reduce((x, b) => x + (b === 10 ? 1 : 0), 0), 0);
    if (logParts.length) await put(`log/app_log.ndjson`, concat(logParts), 6);

    let photoCount = 0;
    let photoBytes = 0;
    if (kind === "full") {
      const present = new Set(await photos.list());
      for (const r of await db.query<{ id: string }>(`SELECT id FROM product_photo ORDER BY rowid`)) {
        if (!present.has(r.id)) continue;
        const bytes = await photos.read(r.id);
        await put(`photos/${r.id}.jpg`, bytes, 0);
        photoCount++;
        photoBytes += bytes.length;
        if (present.has(`${r.id}_t`)) await put(`photos/${r.id}_t.jpg`, await photos.read(`${r.id}_t`), 0);
      }
    }
    const settings = (await db.query<{ shop_name: string }>(`SELECT shop_name FROM settings WHERE id = 1`))[0];
    const now = ctx.now();
    const manifest: Manifest = {
      format: FORMAT, format_version: SUPPORTED_FORMAT_VERSION, kind, schema_version: await currentVersion(db), app_version: opts.appVersion ?? "0.0.0", created_at: now.getTime(),
      created_solar: isoToSolar(tehranDate(now)), shop_name: settings?.shop_name ?? "", counts, photos: { count: photoCount, bytes: photoBytes }, files,
    };
    const bytes = zipSync({ "manifest.json": [strToU8(JSON.stringify(manifest, null, 1)), { level: 6 }], ...entries });
    return { bytes, manifest, fileName: backupFileName(kind, now, manifest.shop_name) };
  });
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// ---------- validate ----------
export type ParsedBackup = { manifest: Manifest; tables: Map<string, Record<string, unknown>[]>; photos: Map<string, Uint8Array>; preview: BackupPreview };
export type BackupPreview = { kind: BackupKind; createdAt: number; createdSolar: string; shopName: string; counts: Record<string, number>; photoCount: number; schemaVersion: number };

/**
 * SEC-09: everything is checked BEFORE any data is touched: zip, manifest, format_version (newer is refused),
 * kind, schema_version (newer is refused), sha256 of every entry, row counts, photo entries vs kind.
 */
export async function validateBackup(bytes: Uint8Array, opts: { migrations?: Migration[] } = {}): Promise<ParsedBackup> {
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(bytes);
  } catch {
    throw new DomainError("backup_not_zip", "The file is not a valid backup archive");
  }
  const mf = zip["manifest.json"];
  if (!mf) throw new DomainError("backup_no_manifest", "manifest.json is missing");
  let m: Manifest;
  try {
    m = JSON.parse(strFromU8(mf)) as Manifest;
  } catch {
    throw new DomainError("backup_bad_manifest", "manifest.json is not valid JSON");
  }
  if (m.format !== FORMAT || !Number.isInteger(m.format_version) || !Number.isInteger(m.schema_version) || typeof m.counts !== "object" || !m.counts || typeof m.files !== "object" || !m.files)
    throw new DomainError("backup_bad_format", "This is not a backup of this app");
  if (m.format_version > SUPPORTED_FORMAT_VERSION) throw new DomainError("backup_newer_format", "This backup was made by a newer app version; update the app first", { fileVersion: m.format_version, supported: SUPPORTED_FORMAT_VERSION });
  const kind: BackupKind = (m.kind as BackupKind | undefined) ?? "full"; // a file without `kind` is a full backup (ADR-004)
  if (kind !== "full" && kind !== "data_only") throw new DomainError("backup_bad_kind", "Unknown backup kind");
  const latest = latestVersion(opts.migrations);
  if (m.schema_version > latest) throw new DomainError("backup_newer_schema", "This backup needs a newer app version; update the app first", { fileSchema: m.schema_version, appSchema: latest });
  if (m.schema_version < 1) throw new DomainError("backup_bad_format", "Bad schema_version");

  for (const path of Object.keys(zip)) if (path !== "manifest.json" && !(path in m.files) && !path.endsWith("/")) throw new DomainError("backup_unlisted_file", `Unlisted file ${path}`, { path });
  for (const [path, want] of Object.entries(m.files)) {
    const data = zip[path];
    if (!data) throw new DomainError("backup_missing_file", `Missing file ${path}`, { path });
    if (`sha256:${await sha256Hex(data)}` !== want) throw new DomainError("backup_checksum", `Checksum mismatch in ${path}`, { path });
  }
  const known = new Set<string>([...BACKUP_TABLES, LOG_TABLE]);
  const tables = new Map<string, Record<string, unknown>[]>();
  for (const t of known) tables.set(t, []);
  for (const path of Object.keys(m.files).sort()) {
    const mt = /^data\/([a-z_]+)\.\d{4}\.ndjson$/.exec(path);
    const lg = path === "log/app_log.ndjson";
    if (!mt && !lg) continue;
    const table = lg ? LOG_TABLE : mt![1];
    if (!known.has(table) || table === LOG_TABLE !== lg) throw new DomainError("backup_unknown_table", `Unknown table ${table}`, { table });
    for (const line of strFromU8(zip[path]).split("\n")) {
      if (!line) continue;
      let row: unknown;
      try {
        row = JSON.parse(line);
      } catch {
        throw new DomainError("backup_bad_row", `Unreadable row in ${path}`, { path });
      }
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new DomainError("backup_bad_row", `Bad row in ${path}`, { path });
      tables.get(table)!.push(row as Record<string, unknown>);
    }
  }
  for (const t of known) {
    const want = m.counts[t] ?? 0;
    if (tables.get(t)!.length !== want) throw new DomainError("backup_count_mismatch", `Row count of ${t} differs from the manifest`, { table: t, want, got: tables.get(t)!.length });
  }
  const photos = new Map<string, Uint8Array>();
  for (const path of Object.keys(m.files)) {
    const pm = /^photos\/(.+)\.jpg$/.exec(path);
    if (pm) photos.set(pm[1], zip[path]);
  }
  const mains = [...photos.keys()].filter((k) => !isThumb(k));
  if (kind === "data_only" && (photos.size > 0 || Object.keys(m.files).some((p) => p.startsWith("photos/")))) throw new DomainError("backup_unexpected_photos", "A data-only backup must not contain photos");
  if (kind === "full" && mains.length !== (m.photos?.count ?? 0)) throw new DomainError("backup_photo_mismatch", "Photo count differs from the manifest", { want: m.photos?.count, got: mains.length });
  return {
    manifest: { ...m, kind },
    tables, photos,
    preview: { kind, createdAt: m.created_at, createdSolar: m.created_solar, shopName: m.shop_name, counts: m.counts, photoCount: mains.length, schemaVersion: m.schema_version },
  };
}

// ---------- restore ----------
export type RestoreResult = { kind: BackupKind; counts: Record<string, number>; absentPhotos: number; deletedOrphans: string[]; writtenPhotos: number; hadData: boolean };

async function hasBusinessData(db: SqlDriver): Promise<boolean> {
  const r = await db.query<{ n: number }>(`SELECT (SELECT COUNT(*) FROM product) + (SELECT COUNT(*) FROM orders) + (SELECT COUNT(*) FROM customer) + (SELECT COUNT(*) FROM purchase) AS n`);
  return (r[0]?.n ?? 0) > 0;
}
async function insertRows(db: SqlDriver, table: string, rows: Record<string, unknown>[]): Promise<void> {
  if (!rows.length) return;
  const cols = (await db.query<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((c) => c.name);
  const keys = Object.keys(rows[0]);
  for (const k of keys) if (!cols.includes(k)) throw new DomainError("backup_unknown_column", `Unknown column ${table}.${k}`, { table, column: k });
  const verb = table === "settings" ? "INSERT OR REPLACE" : "INSERT";
  const per = Math.max(1, Math.floor(900 / keys.length));
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const ph = `(${keys.map(() => "?").join(",")})`;
    await db.exec(`${verb} INTO ${table} (${keys.join(",")}) VALUES ${chunk.map(() => ph).join(",")}`, chunk.flatMap((r) => keys.map((k) => r[k] ?? null)));
  }
}

/**
 * Replaces every entity except DEVICE_LOCAL, atomically (FR-68). Photos: a full file brings its images; a quick file keeps the
 * images already on the phone for the restored `product_photo` rows and flags the rest `absent` (FR-72). Files whose id no
 * restored row references are deleted AFTER the commit; a referenced file is never deleted.
 * `onSnapshot` receives a data-only safety snapshot of the current data before it is replaced (ADR-004 step 4).
 */
export async function restoreBackup(
  db: SqlDriver, bytes: Uint8Array, photos: PhotoStore,
  opts: { now?: () => Date; migrations?: Migration[]; onSnapshot?: (snap: BuiltBackup) => Promise<void> | void; appVersion?: string } = {},
): Promise<RestoreResult> {
  const parsed = await validateBackup(bytes, { migrations: opts.migrations });
  const { manifest } = parsed;
  const ctx = createCtx(db, { now: opts.now });
  const hadData = await hasBusinessData(db);
  if (hadData && opts.onSnapshot) await opts.onSnapshot(await buildBackup(ctx, "data_only", photos, { appVersion: opts.appVersion, migrations: opts.migrations }));
  const onDisk = new Set((await photos.list()).filter((id) => !isThumb(id)));
  const inArchive = new Set([...parsed.photos.keys()].filter((id) => !isThumb(id)));

  let absentPhotos = 0;
  await inTx(ctx, async (c) => {
    const tx = c.db;
    await tx.exec(`PRAGMA defer_foreign_keys = ON`);
    // 1. drop every app table except device_local (children first)
    const existing = (await tx.query<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'device_local'`)).map((r) => r.name);
    const order = [...[...BACKUP_TABLES, LOG_TABLE].reverse(), ...existing.filter((n) => !([...BACKUP_TABLES, LOG_TABLE] as string[]).includes(n))];
    for (const t of order) if (existing.includes(t)) await tx.exec(`DROP TABLE ${t}`);
    // 2. schema as of the file's version, rows, then the migrations the file predates
    await migrate(tx, { migrations: opts.migrations, to: manifest.schema_version, now: opts.now });
    for (const t of BACKUP_TABLES) await insertRows(tx, t, parsed.tables.get(t)!);
    await insertRows(tx, LOG_TABLE, parsed.tables.get(LOG_TABLE)!);
    await migrate(tx, { migrations: opts.migrations, now: opts.now });
    // 3. photo flags
    const present = manifest.kind === "full" ? new Set([...inArchive, ...onDisk]) : onDisk;
    await tx.exec(`UPDATE product_photo SET absent = 1`);
    const ids = [...present];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      await tx.exec(`UPDATE product_photo SET absent = 0 WHERE id IN (${chunk.map(() => "?").join(",")})`, chunk);
    }
    absentPhotos = (await tx.query<{ n: number }>(`SELECT COUNT(*) AS n FROM product_photo WHERE absent = 1`))[0].n;
    // 4. integrity: foreign keys, stock caches, row counts
    const fk = await tx.query(`PRAGMA foreign_key_check`);
    if (fk.length) throw new DomainError("backup_fk_violation", "The backup has rows that point to missing rows", { rows: fk.length });
    const bad = await checkStockIntegrity({ db: tx });
    if (bad.length) throw new DomainError("backup_stock_mismatch", "Stock in the backup does not match its movements", { variants: bad.length });
    for (const [t, n] of Object.entries(await backupCounts(tx))) if (n !== (manifest.counts[t] ?? 0)) throw new DomainError("backup_count_mismatch", `Row count of ${t} changed during restore`, { table: t });
    // 5. the data is covered up to the file's creation (ADR-004 step 6); a restore marker lets a killed run resume
    const created = new Date(manifest.created_at).toISOString();
    await tx.exec(`UPDATE settings SET last_backup_at = ?, last_backup_kind = ?, last_full_backup_at = CASE WHEN ? = 'full' THEN ? ELSE last_full_backup_at END WHERE id = 1`, [created, manifest.kind, manifest.kind, created]);
    await tx.exec(`UPDATE device_local SET restore_pending = 1 WHERE id = 1`);
  });

  // After commit: photo files, orphan cleanup, clear the marker. Every step is idempotent.
  let writtenPhotos = 0;
  if (manifest.kind === "full") for (const [id, data] of parsed.photos) { await photos.write(id, data); writtenPhotos++; }
  const referenced = new Set((await db.query<{ id: string }>(`SELECT id FROM product_photo`)).map((r) => r.id));
  const deletedOrphans: string[] = [];
  for (const id of await photos.list()) if (!referenced.has(baseId(id))) { await photos.delete(id); deletedOrphans.push(id); }
  await db.exec(`UPDATE device_local SET restore_pending = 0 WHERE id = 1`);
  return { kind: manifest.kind, counts: manifest.counts, absentPhotos, deletedOrphans, writtenPhotos, hadData };
}

/** Finishes a restore that was killed after the commit (start-up, `device_local.restore_pending = 1`): removes orphan photo files. */
export async function finishPendingRestore(db: SqlDriver, photos: PhotoStore): Promise<string[]> {
  const referenced = new Set((await db.query<{ id: string }>(`SELECT id FROM product_photo`)).map((r) => r.id));
  const deleted: string[] = [];
  for (const id of await photos.list()) if (!referenced.has(baseId(id))) { await photos.delete(id); deleted.push(id); }
  await db.exec(`UPDATE device_local SET restore_pending = 0 WHERE id = 1`);
  return deleted;
}
