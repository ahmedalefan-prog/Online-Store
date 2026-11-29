import { DomainError, assertInt } from "../../domain/errors";
import { spreadExtraCosts } from "../../domain/pricing";
import { weightedAverage } from "../../domain/weightedAverage";
import { type Ctx, type Method, inTx, moveStock, one, requireMethod, requireText, stamp } from "./shared";

export type PurchaseLineInput = { variantId: string; qty: number; /** whole Toman per unit, > 0 (FR-38) */ unitCost: number };

/**
 * FR-37: supplier purchase, paid at receipt (A13). Extra costs are spread by line value (largest remainder, exact).
 * Each line raises on-hand and re-weights THAT VARIANT's average cost in whole Toman (FR-07), on the stock before receipt.
 */
export async function receivePurchase(ctx: Ctx, lines: PurchaseLineInput[], extra: number, meta: { supplierId?: string | null; method?: Method; extraNote?: string; notes?: string } = {}): Promise<{ id: string; number: number }> {
  if (!lines.length) throw new DomainError("no_lines", "A purchase needs at least one line");
  assertInt(extra, "extra", { min: 0 });
  const method = meta.method ?? "cash";
  requireMethod(method);
  for (const l of lines) {
    assertInt(l.qty, "qty", { min: 1 });
    assertInt(l.unitCost, "unitCost", { min: 1 });
  }
  return inTx(ctx, async (c) => {
    const s = await stamp(c);
    if (meta.supplierId && !(await one(c.db, `SELECT 1 FROM supplier WHERE id = ?`, [meta.supplierId]))) throw new DomainError("supplier_not_found", "Unknown supplier");
    const shares = spreadExtraCosts(lines.map((l) => l.qty * l.unitCost), extra);
    const number = (await one<{ n: number }>(c.db, `SELECT next_purchase_number AS n FROM settings WHERE id = 1`))!.n;
    await c.db.exec(`UPDATE settings SET next_purchase_number = next_purchase_number + 1 WHERE id = 1`);
    const id = c.newId();
    const total = lines.reduce((a, l) => a + l.qty * l.unitCost, 0) + extra;
    await c.db.exec(`INSERT INTO purchase (id, number, supplier_id, kind, extra_costs, extra_note, payment_method, total, notes, received_at, business_date) VALUES (?, ?, ?, 'purchase', ?, ?, ?, ?, ?, ?, ?)`,
      [id, number, meta.supplierId ?? null, extra, meta.extraNote ?? "", method, total, meta.notes ?? "", s.at, s.bd]);
    for (const [i, l] of lines.entries()) {
      const v = await one<{ on_hand: number; avg_cost: number }>(c.db, `SELECT on_hand, avg_cost FROM variant WHERE id = ?`, [l.variantId]);
      if (!v) throw new DomainError("variant_not_found", "Unknown variant", { variantId: l.variantId });
      const lineCost = l.qty * l.unitCost + shares[i];
      const avg = weightedAverage(v.on_hand, v.avg_cost, l.qty, lineCost);
      await c.db.exec(`INSERT INTO purchase_line (id, purchase_id, variant_id, qty, unit_cost, extra_share, line_cost) VALUES (?, ?, ?, ?, ?, ?, ?)`, [c.newId(), id, l.variantId, l.qty, l.unitCost, shares[i], lineCost]);
      await moveStock(c, { variantId: l.variantId, type: "purchase", onHand: l.qty, unitCost: Math.round(lineCost / l.qty), refType: "purchase", refId: id }, s);
      await c.db.exec(`UPDATE variant SET avg_cost = ? WHERE id = ?`, [avg, l.variantId]);
    }
    return { id, number };
  });
}

/** FR-39: goods go back to the supplier; lowers stock with a required reason; the average cost does not change. */
export async function purchaseReturn(ctx: Ctx, lines: { variantId: string; qty: number; unitCost?: number }[], reason: string, meta: { supplierId?: string | null; method?: Method } = {}): Promise<{ id: string; number: number }> {
  const why = requireText(reason, "reason_required", "A reason is required for a purchase return");
  if (!lines.length) throw new DomainError("no_lines", "Choose at least one line");
  const method = meta.method ?? "cash";
  requireMethod(method);
  return inTx(ctx, async (c) => {
    const s = await stamp(c);
    const number = (await one<{ n: number }>(c.db, `SELECT next_purchase_number AS n FROM settings WHERE id = 1`))!.n;
    await c.db.exec(`UPDATE settings SET next_purchase_number = next_purchase_number + 1 WHERE id = 1`);
    const id = c.newId();
    let total = 0;
    const rows: { l: (typeof lines)[number]; cost: number }[] = [];
    for (const l of lines) {
      assertInt(l.qty, "qty", { min: 1 });
      const v = await one<{ on_hand: number; avg_cost: number }>(c.db, `SELECT on_hand, avg_cost FROM variant WHERE id = ?`, [l.variantId]);
      if (!v) throw new DomainError("variant_not_found", "Unknown variant", { variantId: l.variantId });
      const cost = l.unitCost ?? v.avg_cost;
      assertInt(cost, "unitCost", { min: 0 });
      total += l.qty * cost;
      rows.push({ l, cost });
    }
    await c.db.exec(`INSERT INTO purchase (id, number, supplier_id, kind, extra_costs, payment_method, total, reason, received_at, business_date) VALUES (?, ?, ?, 'purchase_return', 0, ?, ?, ?, ?, ?)`, [id, number, meta.supplierId ?? null, method, total, why, s.at, s.bd]);
    for (const { l, cost } of rows) {
      await c.db.exec(`INSERT INTO purchase_line (id, purchase_id, variant_id, qty, unit_cost, extra_share, line_cost) VALUES (?, ?, ?, ?, ?, 0, ?)`, [c.newId(), id, l.variantId, l.qty, cost, l.qty * cost]);
      await moveStock(c, { variantId: l.variantId, type: "purchase_return", onHand: -l.qty, unitCost: cost, refType: "purchase", refId: id, reason: why }, s);
    }
    return { id, number };
  });
}

export type PurchaseListItem = { id: string; number: number; supplierId: string | null; supplierName: string | null; kind: "purchase" | "purchase_return"; date: string; method: Method; extra: number; extraNote: string; total: number; lineCount: number; qty: number };
export async function listPurchases(ctx: Ctx, opts: { supplierId?: string; before?: number; limit?: number } = {}): Promise<PurchaseListItem[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.supplierId) { where.push("p.supplier_id = ?"); params.push(opts.supplierId); }
  if (opts.before !== undefined) { where.push("p.number < ?"); params.push(opts.before); }
  const rows = await ctx.db.query<{ id: string; number: number; supplier_id: string | null; sname: string | null; kind: "purchase" | "purchase_return"; business_date: string; payment_method: Method; extra_costs: number; extra_note: string; total: number; n: number; q: number }>(
    `SELECT p.*, s.name AS sname, (SELECT COUNT(*) FROM purchase_line l WHERE l.purchase_id = p.id) AS n, (SELECT COALESCE(SUM(qty), 0) FROM purchase_line l WHERE l.purchase_id = p.id) AS q
     FROM purchase p LEFT JOIN supplier s ON s.id = p.supplier_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY p.number DESC LIMIT ?`, [...params, opts.limit ?? 50]);
  return rows.map((r) => ({ id: r.id, number: r.number, supplierId: r.supplier_id, supplierName: r.sname, kind: r.kind, date: r.business_date, method: r.payment_method, extra: r.extra_costs, extraNote: r.extra_note, total: r.total, lineCount: r.n, qty: r.q }));
}
export async function getPurchase(ctx: Ctx, id: string): Promise<(PurchaseListItem & { lines: { variantId: string; productName: string; size: string; color: string; qty: number; unitCost: number; extraShare: number; lineCost: number }[] }) | null> {
  const num = await one<{ number: number }>(ctx.db, `SELECT number FROM purchase WHERE id = ?`, [id]);
  if (!num) return null;
  const [head] = await listPurchases(ctx, { before: num.number + 1, limit: 1 });
  const lines = await ctx.db.query<{ variant_id: string; pname: string; size: string; colour: string; qty: number; unit_cost: number; extra_share: number; line_cost: number }>(
    `SELECT l.variant_id, p.name AS pname, v.size, v.colour, l.qty, l.unit_cost, l.extra_share, l.line_cost FROM purchase_line l JOIN variant v ON v.id = l.variant_id JOIN product p ON p.id = v.product_id WHERE l.purchase_id = ? ORDER BY l.rowid`, [id]);
  return { ...head, lines: lines.map((l) => ({ variantId: l.variant_id, productName: l.pname, size: l.size, color: l.colour, qty: l.qty, unitCost: l.unit_cost, extraShare: l.extra_share, lineCost: l.line_cost })) };
}
