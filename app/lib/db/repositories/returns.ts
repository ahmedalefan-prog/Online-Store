import { DomainError, assertInt } from "../../domain/errors";
import { netAfterInvoiceDiscount, returnRefund } from "../../domain/pricing";
import { weightedAverage } from "../../domain/weightedAverage";
import { type Ctx, type Method, type Stamp, checkAvailability, inTx, moveStock, one, recomputeOrder, requireMethod, stamp } from "./shared";
import { type OrderLineInput, addPaymentTx, addRefundTx } from "./orders";

export type ReturnLineInput = { /** one of the two identifies the sold line */ orderLineId?: string; variantId?: string; qty: number; /** back on the shelf (true) or damaged (false) */ restock: boolean };
export type ReturnInput = {
  kind: "return" | "exchange";
  lines: ReturnLineInput[];
  /** how money goes back when the customer has paid more than the order is now worth; `none` is only valid when nothing is due back */
  refundMethod: Method | "credit" | "none";
  reason?: string;
  /** exchange: replacement items added to the SAME order (prototype behaviour) */
  addLines?: OrderLineInput[];
  /** exchange: payment of the difference, taken at once (optional) */
  payNow?: { method: Method; amount: number; reference?: string };
  confirmOversell?: boolean;
};
export type ReturnPreview = { returnValue: number; addedTotal: number; /** the customer still owes this after the exchange */ toPay: number; /** the shop owes this back (what the refund method must cover) */ toRefund: number; lines: { orderLineId: string; qty: number; refund: number }[] };

type LineRow = { id: string; variant_id: string; qty: number; unit_price: number; line_discount: number; unit_cost: number | null; exchange_return_id: string | null; rq: number };

async function loadOrderForReturn(c: Ctx, number: number) {
  const o = await one<{ id: string; status: string; customer_id: string | null; invoice_discount: number; delivery_fee: number; total: number; paid: number; returned: number }>(c.db, `SELECT id, status, customer_id, invoice_discount, delivery_fee, total, paid, returned FROM orders WHERE number = ?`, [number]);
  if (!o) throw new DomainError("order_not_found", "Unknown order", { number });
  if (o.status !== "delivered") throw new DomainError("order_not_delivered", "Only a delivered order can have returns", { status: o.status });
  const lines = await c.db.query<LineRow>(
    `SELECT l.id, l.variant_id, l.qty, l.unit_price, l.line_discount, l.unit_cost, l.exchange_return_id,
            COALESCE((SELECT SUM(rl.qty) FROM return_line rl WHERE rl.order_line_id = l.id), 0) AS rq FROM order_line l WHERE l.order_id = ? ORDER BY l.line_no`, [o.id]);
  return { o, lines };
}

/** Resolves input lines to order lines, checks FR-35 and computes each refund (FR-33). */
function resolve(lines: LineRow[], invoiceDiscount: number, input: ReturnLineInput[]) {
  if (!input.length) throw new DomainError("no_lines", "Choose at least one line to return");
  // The invoice discount is shared among the ORIGINAL lines only; exchange lines carry no share.
  const originals = lines.filter((l) => !l.exchange_return_id);
  const nets = netAfterInvoiceDiscount(originals.map((l) => ({ qty: l.qty, unitPrice: l.unit_price, discount: l.line_discount })), invoiceDiscount);
  const netOf = new Map<string, number>(originals.map((l, i) => [l.id, nets[i]]));
  const taken = new Map<string, number>(); // qty already claimed by earlier input lines
  return input.map((r) => {
    assertInt(r.qty, "qty", { min: 1 });
    const candidates = lines.filter((l) => (r.orderLineId ? l.id === r.orderLineId : l.variant_id === r.variantId));
    const line = candidates.find((l) => l.qty - l.rq - (taken.get(l.id) ?? 0) >= r.qty);
    if (!line) {
      if (!candidates.length) throw new DomainError("line_not_found", "That item is not on this order");
      throw new DomainError("return_qty_exceeded", "More than the returnable quantity", { max: Math.max(...candidates.map((l) => l.qty - l.rq - (taken.get(l.id) ?? 0))) });
    }
    const already = line.rq + (taken.get(line.id) ?? 0);
    const net = netOf.get(line.id) ?? line.qty * line.unit_price - line.line_discount;
    taken.set(line.id, (taken.get(line.id) ?? 0) + r.qty);
    return { line, qty: r.qty, restock: r.restock, refund: returnRefund(net, line.qty, already, r.qty) };
  });
}

/** What the screen shows before saving: refund per line, and for an exchange the difference to pay or to refund. */
export async function previewReturn(ctx: Ctx, number: number, input: Pick<ReturnInput, "lines" | "addLines">): Promise<ReturnPreview> {
  const { o, lines } = await loadOrderForReturn(ctx, number);
  const res = resolve(lines, o.invoice_discount, input.lines);
  const returnValue = res.reduce((a, r) => a + r.refund, 0);
  let addedTotal = 0;
  for (const l of input.addLines ?? []) {
    const v = await one<{ sale_price: number; price_override: number | null }>(ctx.db, `SELECT p.sale_price, v.price_override FROM variant v JOIN product p ON p.id = v.product_id WHERE v.id = ?`, [l.variantId]);
    if (!v) throw new DomainError("variant_not_found", "Unknown variant", { variantId: l.variantId });
    addedTotal += l.qty * (l.unitPrice ?? v.price_override ?? v.sale_price) - (l.discount ?? 0);
  }
  const due = o.total + addedTotal - (o.returned + returnValue);
  return { returnValue, addedTotal, toPay: Math.max(0, due - o.paid), toRefund: Math.max(0, o.paid - due), lines: res.map((r) => ({ orderLineId: r.line.id, qty: r.qty, refund: r.refund })) };
}

/**
 * FR-33..36. One transaction: return lines, stock back (restock only, at the line's cost snapshot with the variant's
 * average re-weighted), exchange lines sold, money back only for what the customer actually paid beyond the new
 * total (a credit sale's return first lowers the debt), refund payment or store credit, caches refreshed.
 */
export async function recordReturn(ctx: Ctx, number: number, input: ReturnInput): Promise<{ returnId: string; returnValue: number; refunded: number; remaining: number }> {
  if (input.kind === "return" && input.addLines?.length) throw new DomainError("not_an_exchange", "Replacement items need kind = exchange");
  if (input.refundMethod !== "credit" && input.refundMethod !== "none") requireMethod(input.refundMethod);
  return inTx(ctx, async (c) => {
    const s = await stamp(c);
    const { o, lines } = await loadOrderForReturn(c, number);
    const res = resolve(lines, o.invoice_discount, input.lines);
    const returnValue = res.reduce((a, r) => a + r.refund, 0);
    const returnId = c.newId();
    // Replacement lines are validated first so a bad one leaves nothing behind.
    const add: { variantId: string; qty: number; unitPrice: number; discount: number; avgCost: number }[] = [];
    for (const l of input.addLines ?? []) {
      assertInt(l.qty, "qty", { min: 1 });
      const v = await one<{ sale_price: number; price_override: number | null; avg_cost: number; p_arch: string | null; v_arch: string | null }>(c.db, `SELECT p.sale_price, v.price_override, v.avg_cost, p.archived_at AS p_arch, v.archived_at AS v_arch FROM variant v JOIN product p ON p.id = v.product_id WHERE v.id = ?`, [l.variantId]);
      if (!v) throw new DomainError("variant_not_found", "Unknown variant", { variantId: l.variantId });
      if (v.p_arch || v.v_arch) throw new DomainError("archived_item", "This product is archived", { variantId: l.variantId });
      const unitPrice = l.unitPrice ?? v.price_override ?? v.sale_price;
      assertInt(unitPrice, "unitPrice", { min: 0 });
      assertInt(l.discount ?? 0, "discount", { min: 0, max: l.qty * unitPrice });
      add.push({ variantId: l.variantId, qty: l.qty, unitPrice, discount: l.discount ?? 0, avgCost: v.avg_cost });
    }
    const want = new Map<string, number>();
    for (const a of add) want.set(a.variantId, (want.get(a.variantId) ?? 0) + a.qty);
    await checkAvailability(c, want, input.confirmOversell);

    await c.db.exec(`INSERT INTO returns (id, order_id, kind, refund_method, return_value, refund_amount, reason, at, business_date) VALUES (?, ?, ?, 'none', ?, 0, ?, ?, ?)`, [returnId, o.id, input.kind, returnValue, input.reason ?? "", s.at, s.bd]);
    for (const r of res) {
      await c.db.exec(`INSERT INTO return_line (id, return_id, order_line_id, qty, restock, refund_amount) VALUES (?, ?, ?, ?, ?, ?)`, [c.newId(), returnId, r.line.id, r.qty, r.restock, r.refund]);
      if (r.restock) await restock(c, r.line.variant_id, r.qty, r.line.unit_cost, returnId, s);
    }
    let lineNo = lines.length;
    for (const a of add) {
      await c.db.exec(`INSERT INTO order_line (id, order_id, line_no, variant_id, qty, unit_price, line_discount, unit_cost, sale_at, sale_business_date, exchange_return_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [c.newId(), o.id, ++lineNo, a.variantId, a.qty, a.unitPrice, a.discount, a.avgCost, s.at, s.bd, returnId]);
      await moveStock(c, { variantId: a.variantId, type: "sale", onHand: -a.qty, unitCost: a.avgCost, refType: "order", refId: o.id }, s);
    }
    await recomputeOrder(c, o.id);

    // Money: the shop owes back only what was paid beyond the order's new value.
    const t = (await one<{ total: number; paid: number; returned: number }>(c.db, `SELECT total, paid, returned FROM orders WHERE id = ?`, [o.id]))!;
    const owed = Math.max(0, t.paid - (t.total - t.returned));
    const cap = input.kind === "return" ? Math.min(owed, returnValue) : owed;
    let refunded = 0;
    if (cap > 0) {
      if (input.refundMethod === "none") throw new DomainError("refund_method_required", "Choose how to refund the customer", { amount: cap });
      const method = input.refundMethod === "credit" ? "store_credit" : input.refundMethod;
      await addRefundTx(c, o.id, method, cap, input.kind === "exchange" ? "exchange" : "return", s);
      refunded = cap;
      await c.db.exec(`UPDATE returns SET refund_method = ?, refund_amount = ? WHERE id = ?`, [method, cap, returnId]);
    }
    if (input.payNow && input.payNow.amount > 0) await addPaymentTx(c, o.id, input.payNow, s);
    await recomputeOrder(c, o.id);
    const end = (await one<{ total: number; paid: number; returned: number }>(c.db, `SELECT total, paid, returned FROM orders WHERE id = ?`, [o.id]))!;
    return { returnId, returnValue, refunded, remaining: Math.max(0, end.total - end.returned - end.paid) };
  });
}

/** Goods back on the shelf at the original line's cost; the variant's average is re-weighted (data-model: returns re-enter at the line's unit_cost). */
async function restock(c: Ctx, variantId: string, qty: number, lineCost: number | null, returnId: string, s: Stamp): Promise<void> {
  const v = (await one<{ on_hand: number; avg_cost: number }>(c.db, `SELECT on_hand, avg_cost FROM variant WHERE id = ?`, [variantId]))!;
  const cost = lineCost ?? v.avg_cost;
  const avg = weightedAverage(v.on_hand, v.avg_cost, qty, qty * cost);
  await moveStock(c, { variantId, type: "return_in", onHand: qty, unitCost: cost, refType: "return", refId: returnId }, s);
  await c.db.exec(`UPDATE variant SET avg_cost = ? WHERE id = ?`, [avg, variantId]);
}
