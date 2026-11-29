import { businessDate, toIso } from "../../domain/dates";
import { DomainError } from "../../domain/errors";
import type { SqlDriver } from "../driver";

/** Everything a repository function needs. `now` and `newId` are injected so tests are deterministic. */
export type Ctx = {
  db: SqlDriver;
  now: () => Date;
  newId: () => string;
  /** PBKDF2 iterations for NEW PINs (ADR-008 default 310,000). Tests lower it. */
  pinIterations?: number;
};

export function createCtx(db: SqlDriver, opts: Partial<Omit<Ctx, "db">> = {}): Ctx {
  return { db, now: opts.now ?? (() => new Date()), newId: opts.newId ?? (() => crypto.randomUUID()), pinIterations: opts.pinIterations };
}

/** Runs `fn` in ONE transaction with a context bound to it. All multi-row writes go through here. */
export function inTx<T>(ctx: Ctx, fn: (c: Ctx) => Promise<T>): Promise<T> {
  return ctx.db.transaction((tx) => fn({ ...ctx, db: tx }));
}

export type Stamp = { at: string; bd: string };
export async function lastClosedDate(c: Ctx): Promise<string | null> {
  const r = await c.db.query<{ d: string | null }>(`SELECT MAX(business_date) AS d FROM day_close`);
  return r[0]?.d ?? null;
}
/** Timestamp + business date for a write happening now (FR-46). */
export async function stamp(c: Ctx): Promise<Stamp> {
  const now = c.now();
  return { at: toIso(now), bd: businessDate(now, await lastClosedDate(c)) };
}

export async function one<T = Record<string, unknown>>(db: SqlDriver, sql: string, params?: unknown[]): Promise<T | null> {
  return (await db.query<T>(sql, params))[0] ?? null;
}
export async function scalar(db: SqlDriver, sql: string, params?: unknown[]): Promise<number> {
  const r = await db.query<{ v: number | null }>(sql, params);
  return r[0]?.v ?? 0;
}

export type Method = "cash" | "card" | "transfer";

export type MoveInput = {
  variantId: string;
  type: "purchase" | "sale" | "reserve" | "release" | "return_in" | "damaged" | "adjust" | "purchase_return";
  onHand?: number;
  reserved?: number;
  unitCost?: number | null;
  refType: "order" | "purchase" | "return" | "adjustment";
  refId: string | null;
  reason?: string | null;
  note?: string | null;
};
/** The ONLY way stock changes: a movement row and the variant cache in the same transaction (NFR-12). */
export async function moveStock(c: Ctx, m: MoveInput, s: Stamp): Promise<void> {
  const oh = m.onHand ?? 0;
  const rs = m.reserved ?? 0;
  await c.db.exec(
    `INSERT INTO stock_movement (id, variant_id, type, qty_on_hand_delta, qty_reserved_delta, unit_cost, ref_type, ref_id, reason, note, at, business_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [c.newId(), m.variantId, m.type, oh, rs, m.unitCost ?? null, m.refType, m.refId, m.reason ?? null, m.note ?? null, s.at, s.bd],
  );
  await c.db.exec(`UPDATE variant SET on_hand = on_hand + ?, reserved = reserved + ?, updated_at = ? WHERE id = ?`, [oh, rs, s.at, m.variantId]);
}

export type Shortage = { variantId: string; available: number; requested: number };
/** Oversell guard (FR-15, A9): throws `insufficient_stock` with the shortages unless the owner confirmed. */
export async function checkAvailability(c: Ctx, wants: Map<string, number>, confirm: boolean | undefined): Promise<Shortage[]> {
  const shortages: Shortage[] = [];
  for (const [variantId, requested] of wants) {
    if (requested <= 0) continue;
    const v = await one<{ on_hand: number; reserved: number }>(c.db, `SELECT on_hand, reserved FROM variant WHERE id = ?`, [variantId]);
    if (!v) throw new DomainError("variant_not_found", "Unknown variant", { variantId });
    const available = v.on_hand - v.reserved;
    if (available < requested) shortages.push({ variantId, available, requested });
  }
  if (shortages.length && !confirm) throw new DomainError("insufficient_stock", "Not enough stock", { shortages });
  return shortages;
}

/** Refreshes the cached `total`, `paid`, `returned` and `payment_status` of an order from its rows. Call at the end of every write that touches lines, payments or returns. */
export async function recomputeOrder(c: Ctx, orderId: string): Promise<void> {
  await c.db.exec(
    `UPDATE orders SET
       total = COALESCE((SELECT SUM(qty * unit_price - line_discount) FROM order_line WHERE order_id = orders.id), 0) - invoice_discount + delivery_fee,
       paid = COALESCE((SELECT SUM(CASE direction WHEN 'in' THEN amount ELSE -amount END) FROM payment WHERE order_id = orders.id AND voided_at IS NULL), 0),
       returned = COALESCE((SELECT SUM(return_value) FROM returns WHERE order_id = orders.id), 0)
     WHERE id = ?`,
    [orderId],
  );
  await c.db.exec(
    `UPDATE orders SET payment_status = CASE
       WHEN paid >= total - returned THEN 'paid'
       WHEN paid <= 0 THEN 'unpaid'
       ELSE 'partial' END
     WHERE id = ?`,
    [orderId],
  );
}

export const asBool = (v: unknown) => v === 1 || v === true;
export const trimmed = (s: string | null | undefined) => (s ?? "").trim();
export function requireText(value: string | null | undefined, code: string, message: string): string {
  const t = trimmed(value);
  if (!t) throw new DomainError(code, message);
  return t;
}
export function requireMethod(m: string, allowStoreCredit = false): void {
  if (m === "cash" || m === "card" || m === "transfer" || (allowStoreCredit && m === "store_credit")) return;
  throw new DomainError("bad_method", `Unknown payment method ${m}`);
}
