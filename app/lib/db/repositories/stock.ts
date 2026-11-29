import { DomainError, assertInt } from "../../domain/errors";
import { type Ctx, inTx, moveStock, one, requireText, stamp } from "./shared";

export type AdjustReason = "count" | "damage" | "gift" | "lost";

/** FR-06: +/- change of on-hand stock with a REQUIRED reason; `damage` is recorded as a `damaged` movement. */
export async function adjustStock(ctx: Ctx, variantId: string, delta: number, reason: AdjustReason, note?: string): Promise<void> {
  assertInt(delta, "delta");
  if (delta === 0) throw new DomainError("zero_adjustment", "Nothing to adjust");
  if (!["count", "damage", "gift", "lost"].includes(reason)) throw new DomainError("reason_required", "A reason is required for a stock adjustment");
  await inTx(ctx, async (c) => {
    const v = await one<{ avg_cost: number }>(c.db, `SELECT avg_cost FROM variant WHERE id = ?`, [variantId]);
    if (!v) throw new DomainError("variant_not_found", "Unknown variant");
    await moveStock(c, { variantId, type: reason === "damage" ? "damaged" : "adjust", onHand: delta, refType: "adjustment", refId: null, reason, note: note?.trim() || null, unitCost: v.avg_cost }, await stamp(c));
  });
}
/** Counted quantity instead of a delta. */
export async function setCountedStock(ctx: Ctx, variantId: string, counted: number, note?: string): Promise<void> {
  assertInt(counted, "counted", { min: 0 });
  const v = await one<{ on_hand: number }>(ctx.db, `SELECT on_hand FROM variant WHERE id = ?`, [variantId]);
  if (!v) throw new DomainError("variant_not_found", "Unknown variant");
  if (counted === v.on_hand) return;
  await adjustStock(ctx, variantId, counted - v.on_hand, "count", note);
}

export type MovementRow = { id: string; at: string; businessDate: string; variantId: string; size: string; color: string; type: string; onHandDelta: number; reservedDelta: number; unitCost: number | null; refType: string; refId: string | null; refNumber: number | null; reason: string | null; note: string | null };
/** Stock history for S14: newest first, 100 per page (keyset on `at`,`id`). */
export async function listMovements(ctx: Ctx, opts: { productId?: string; variantId?: string; before?: { at: string; id: string }; limit?: number }): Promise<MovementRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.variantId) { where.push("m.variant_id = ?"); params.push(opts.variantId); }
  if (opts.productId) { where.push("v.product_id = ?"); params.push(opts.productId); }
  if (opts.before) { where.push("(m.at < ? OR (m.at = ? AND m.id < ?))"); params.push(opts.before.at, opts.before.at, opts.before.id); }
  const rows = await ctx.db.query<{ id: string; at: string; business_date: string; variant_id: string; size: string; colour: string; type: string; qty_on_hand_delta: number; qty_reserved_delta: number; unit_cost: number | null; ref_type: string; ref_id: string | null; reason: string | null; note: string | null; onum: number | null }>(
    `SELECT m.*, v.size, v.colour, (CASE WHEN m.ref_type = 'order' THEN (SELECT number FROM orders WHERE id = m.ref_id) END) AS onum
     FROM stock_movement m JOIN variant v ON v.id = m.variant_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY m.at DESC, m.id DESC LIMIT ?`,
    [...params, opts.limit ?? 100],
  );
  return rows.map((r) => ({ id: r.id, at: r.at, businessDate: r.business_date, variantId: r.variant_id, size: r.size, color: r.colour, type: r.type, onHandDelta: r.qty_on_hand_delta, reservedDelta: r.qty_reserved_delta, unitCost: r.unit_cost, refType: r.ref_type, refId: r.ref_id, refNumber: r.onum, reason: r.reason, note: r.note }));
}

export type LowStockRow = { variantId: string; productId: string; productName: string; size: string; color: string; onHand: number; reserved: number; available: number; threshold: number };
const LOW = `v.on_hand > 0 AND v.on_hand - v.reserved <= COALESCE(v.low_stock_threshold, p.low_stock_threshold, c.low_stock_threshold, s.low_stock_default)`;
const LOWFROM = `FROM variant v JOIN product p ON p.id = v.product_id JOIN category c ON c.id = p.category_id JOIN settings s ON s.id = 1 WHERE p.archived_at IS NULL AND v.archived_at IS NULL AND (${LOW})`;
/** FR-08 (prototype rule): something is left but available <= threshold; sold-out variants are a separate state (`outOfStock`). */
export async function lowStock(ctx: Ctx, limit = 200): Promise<LowStockRow[]> {
  const rows = await ctx.db.query<{ id: string; pid: string; pname: string; size: string; colour: string; on_hand: number; reserved: number; thr: number }>(
    `SELECT v.id, p.id AS pid, p.name AS pname, v.size, v.colour, v.on_hand, v.reserved, COALESCE(v.low_stock_threshold, p.low_stock_threshold, c.low_stock_threshold, s.low_stock_default) AS thr ${LOWFROM} ORDER BY (v.on_hand - v.reserved), p.name, v.id LIMIT ?`, [limit]);
  return rows.map((r) => ({ variantId: r.id, productId: r.pid, productName: r.pname, size: r.size, color: r.colour, onHand: r.on_hand, reserved: r.reserved, available: r.on_hand - r.reserved, threshold: r.thr }));
}
export const lowStockCount = async (ctx: Ctx) => (await one<{ n: number }>(ctx.db, `SELECT COUNT(*) AS n ${LOWFROM}`))!.n;

/** NFR-12: rows whose cached on_hand/reserved differ from the sum of their movements. Must be empty. */
export async function checkStockIntegrity(ctx: Pick<Ctx, "db">): Promise<{ variantId: string; onHand: number; sumOnHand: number; reserved: number; sumReserved: number }[]> {
  const rows = await ctx.db.query<{ id: string; on_hand: number; so: number; reserved: number; sr: number }>(
    `SELECT v.id, v.on_hand, COALESCE(SUM(m.qty_on_hand_delta), 0) AS so, v.reserved, COALESCE(SUM(m.qty_reserved_delta), 0) AS sr
     FROM variant v LEFT JOIN stock_movement m ON m.variant_id = v.id GROUP BY v.id HAVING v.on_hand <> so OR v.reserved <> sr`);
  return rows.map((r) => ({ variantId: r.id, onHand: r.on_hand, sumOnHand: r.so, reserved: r.reserved, sumReserved: r.sr }));
}
/** Same idea for orders: cached total/paid/returned/payment_status must equal a recomputation. */
export async function checkOrderIntegrity(ctx: Pick<Ctx, "db">): Promise<number[]> {
  const rows = await ctx.db.query<{ number: number }>(
    `SELECT o.number FROM orders o WHERE
       o.total <> COALESCE((SELECT SUM(qty * unit_price - line_discount) FROM order_line WHERE order_id = o.id), 0) - o.invoice_discount + o.delivery_fee
    OR o.paid <> COALESCE((SELECT SUM(CASE direction WHEN 'in' THEN amount ELSE -amount END) FROM payment WHERE order_id = o.id AND voided_at IS NULL), 0)
    OR o.returned <> COALESCE((SELECT SUM(return_value) FROM returns WHERE order_id = o.id), 0)
    OR o.payment_status <> (CASE WHEN o.paid >= o.total - o.returned THEN 'paid' WHEN o.paid <= 0 THEN 'unpaid' ELSE 'partial' END)`);
  return rows.map((r) => r.number);
}
export const requireReason = (s: string | undefined) => requireText(s, "reason_required", "A reason is required");
