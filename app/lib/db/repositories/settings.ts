import { toIso } from "../../domain/dates";
import { DomainError } from "../../domain/errors";
import { type Ctx, inTx, one } from "./shared";

export type Settings = {
  shopName: string; logoB64: string | null; shopPhone: string; shopAddress: string; invoiceFooter: string;
  uiLanguage: "fa" | "ar"; currencyDisplay: "toman" | "rial"; digits: "local" | "latin";
  lowStockDefault: number;
  /** 1..1440 minutes, or null = only on app restart (FR-63). */
  privacyRehideMinutes: number | null;
  backupInterval: "weekly" | "monthly";
  lastBackupAt: string | null; lastBackupKind: "full" | "data_only" | null; lastFullBackupAt: string | null;
};
type Row = {
  shop_name: string; logo_b64: string | null; shop_phone: string; shop_address: string; invoice_footer: string; ui_language: "fa" | "ar";
  currency_display: "toman" | "rial"; digits: "local" | "latin"; low_stock_default: number; privacy_rehide_minutes: number | null;
  backup_interval: "weekly" | "monthly"; last_backup_at: string | null; last_backup_kind: "full" | "data_only" | null; last_full_backup_at: string | null;
};
const map = (r: Row): Settings => ({
  shopName: r.shop_name, logoB64: r.logo_b64, shopPhone: r.shop_phone, shopAddress: r.shop_address, invoiceFooter: r.invoice_footer,
  uiLanguage: r.ui_language, currencyDisplay: r.currency_display, digits: r.digits, lowStockDefault: r.low_stock_default,
  privacyRehideMinutes: r.privacy_rehide_minutes, backupInterval: r.backup_interval,
  lastBackupAt: r.last_backup_at, lastBackupKind: r.last_backup_kind, lastFullBackupAt: r.last_full_backup_at,
});

export async function getSettings(ctx: Ctx): Promise<Settings> {
  const r = await one<Row>(ctx.db, `SELECT * FROM settings WHERE id = 1`);
  if (!r) throw new DomainError("no_settings", "Settings row missing (database not migrated?)");
  return map(r);
}

const COLUMNS: Record<keyof Settings, string> = {
  shopName: "shop_name", logoB64: "logo_b64", shopPhone: "shop_phone", shopAddress: "shop_address", invoiceFooter: "invoice_footer",
  uiLanguage: "ui_language", currencyDisplay: "currency_display", digits: "digits", lowStockDefault: "low_stock_default",
  privacyRehideMinutes: "privacy_rehide_minutes", backupInterval: "backup_interval",
  lastBackupAt: "last_backup_at", lastBackupKind: "last_backup_kind", lastFullBackupAt: "last_full_backup_at",
};
const BACKUP_FIELDS = new Set<keyof Settings>(["lastBackupAt", "lastBackupKind", "lastFullBackupAt"]);

/** Partial update with validation (never trust the UI): auto-lock 1..1440 or null (0 is rejected, FR-63). */
export async function updateSettings(ctx: Ctx, patch: Partial<Settings>): Promise<Settings> {
  return inTx(ctx, async (c) => {
    const sets: string[] = [];
    const params: unknown[] = [];
    for (const [k, v] of Object.entries(patch) as [keyof Settings, unknown][]) {
      if (!(k in COLUMNS)) throw new DomainError("unknown_setting", `Unknown setting ${k}`);
      if (BACKUP_FIELDS.has(k)) throw new DomainError("use_record_backup", "Backup timestamps are written by recordBackupShared only");
      if (k === "privacyRehideMinutes" && v !== null && (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 1440))
        throw new DomainError("bad_rehide", "Auto-lock must be 1 to 1,440 minutes or 'only on restart'", { min: 1, max: 1440 });
      if (k === "uiLanguage" && v !== "fa" && v !== "ar") throw new DomainError("bad_language", "Language must be fa or ar");
      if (k === "currencyDisplay" && v !== "toman" && v !== "rial") throw new DomainError("bad_currency", "Currency must be toman or rial");
      if (k === "digits" && v !== "local" && v !== "latin") throw new DomainError("bad_digits", "Digits must be local or latin");
      if (k === "backupInterval" && v !== "weekly" && v !== "monthly") throw new DomainError("bad_interval", "Interval must be weekly or monthly");
      if (k === "lowStockDefault" && (!Number.isInteger(v) || (v as number) < 0)) throw new DomainError("bad_threshold", "Threshold must be a whole number >= 0");
      sets.push(`${COLUMNS[k]} = ?`);
      params.push(v);
    }
    if (sets.length) await c.db.exec(`UPDATE settings SET ${sets.join(", ")}, updated_at = ? WHERE id = 1`, [...params, toIso(c.now())]);
    return getSettings(c);
  });
}

export type BackupKind = "full" | "data_only";
/** Called only when the share sheet handed the file to an app (FR-67). Resets the reminder for either kind (A23). */
export async function recordBackupShared(ctx: Ctx, kind: BackupKind, info: { fileName: string; sizeBytes: number; photoCount: number }): Promise<void> {
  await inTx(ctx, async (c) => {
    const at = toIso(c.now());
    await c.db.exec(`UPDATE settings SET last_backup_at = ?, last_backup_kind = ?, last_full_backup_at = CASE WHEN ? = 'full' THEN ? ELSE last_full_backup_at END, updated_at = ? WHERE id = 1`, [at, kind, kind, at, at]);
    await c.db.exec(`INSERT INTO backup_log (id, at, kind, result, file_name, size_bytes, photo_count) VALUES (?, ?, ?, 'shared', ?, ?, ?)`, [c.newId(), at, kind, info.fileName, info.sizeBytes, info.photoCount]);
  });
}
/** Building the file failed (e.g. storage full): log only, `last_backup_at` untouched. */
export async function recordBackupFailed(ctx: Ctx, kind: BackupKind, error: string): Promise<void> {
  await ctx.db.exec(`INSERT INTO backup_log (id, at, kind, result, error) VALUES (?, ?, ?, 'failed', ?)`, [ctx.newId(), toIso(ctx.now()), kind, error]);
}
/** Reminder rule (FR-65, ADR-004): overdue when now - last_backup_at > 7 or 30 days, or never backed up while orders exist. */
export async function backupOverdue(ctx: Ctx): Promise<boolean> {
  const s = await getSettings(ctx);
  const days = s.backupInterval === "weekly" ? 7 : 30;
  if (!s.lastBackupAt) return ((await one<{ n: number }>(ctx.db, `SELECT COUNT(*) AS n FROM orders`))?.n ?? 0) >= 1;
  return ctx.now().getTime() - Date.parse(s.lastBackupAt) > days * 86_400_000;
}

export async function logApp(ctx: Ctx, level: "info" | "warn" | "error", message: string): Promise<void> {
  await ctx.db.exec(`INSERT INTO app_log (id, at, level, message) VALUES (?, ?, ?, ?)`, [ctx.newId(), toIso(ctx.now()), level, message.slice(0, 2000)]);
  // Rotation (ADR-001): keep the newest 5,000 rows. One of the three tables where DELETE is allowed.
  await ctx.db.exec(`DELETE FROM app_log WHERE id IN (SELECT id FROM app_log ORDER BY at DESC, id DESC LIMIT -1 OFFSET 5000)`);
}

/** FR-16: unsaved entry kept as a draft. `draft` is excluded from backups; DELETE is allowed on it. */
export async function saveDraft(ctx: Ctx, key: string, value: unknown): Promise<void> {
  await ctx.db.exec(`INSERT OR REPLACE INTO draft (key, json, updated_at) VALUES (?, ?, ?)`, [key, JSON.stringify(value), toIso(ctx.now())]);
}
export async function getDraft<T = unknown>(ctx: Ctx, key: string): Promise<T | null> {
  const r = await one<{ json: string }>(ctx.db, `SELECT json FROM draft WHERE key = ?`, [key]);
  return r ? (JSON.parse(r.json) as T) : null;
}
export async function clearDraft(ctx: Ctx, key: string): Promise<void> {
  await ctx.db.exec(`DELETE FROM draft WHERE key = ?`, [key]);
}
