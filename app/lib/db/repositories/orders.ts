import { allocate, deallocate, equalPlan } from "../../domain/installments";
import { addDaysIso, isValidIsoDate, tehranDate } from "../../domain/dates";
import { DomainError, assertInt } from "../../domain/errors";
import { orderTotal, subtotal, lineDiscounts } from "../../domain/pricing";
import { type Ctx, type Method, type Stamp, checkAvailability, inTx, moveStock, one, recomputeOrder, requireMethod, requireText, stamp } from "./shared";
import { adjustCredit } from "./parties";

export type Source = "whatsapp" | "telegram" | "instagram" | "walkin" | "other";
export type OrderStatus = "new" | "delivered" | "cancelled";
export type PayStatus = "unpaid" | "partial" | "paid";
const SOURCES: Source[] = ["whatsapp", "telegram", "instagram", "walkin", "other"];

export type OrderLineInput = { variantId: string; qty: number; /** defaults to the variant's effective price */ unitPrice?: number; discount?: number };
export type NewOrderInput = {
  customerId: string | null; source: Source; lines: OrderLineInput[]; invoiceDiscount?: number; deliveryFee?: number; notes?: string;
  quick?: boolean; payments?: { method: Method; amount: number; reference?: string }[]; balanceDueDate?: string | null;
  /** the owner saw "only N available" and confirmed (FR-15, A9) */ confirmOversell?: boolean;
};

type VInfo = { id: string; sale_price: number; price_override: number | null; avg_cost: number; p_arch: string | null; v_arch: string | null };
async function loadVariant(c: Ctx, id: string): Promise<VInfo> {
  const v = await one<VInfo>(c.db, `SELECT v.id, p.sale_price, v.price_override, v.avg_cost, p.archived_at AS p_arch, v.archived_at AS v_arch FROM variant v JOIN product p ON p.id = v.product_id WHERE v.id = ?`, [id]);
  if (!v) throw new DomainError("variant_not_found", "Unknown variant", { variantId: id });
  return v;
}

type Prepared = { variantId: string; qty: number; unitPrice: number; discount: number; avgCost: number };
async function prepareLines(c: Ctx, lines: OrderLineInput[], invoiceDiscount: number, deliveryFee: number): Promise<Prepared[]> {
  if (!lines.length) throw new DomainError("no_lines", "An order needs at least one line");
  assertInt(invoiceDiscount, "invoiceDiscount", { min: 0 });
  assertInt(deliveryFee, "deliveryFee", { min: 0 });
  const out: Prepared[] = [];
  for (const l of lines) {
    assertInt(l.qty, "qty", { min: 1 });
    const v = await loadVariant(c, l.variantId);
    if (v.p_arch || v.v_arch) throw new DomainError("archived_item", "This product is archived", { variantId: l.variantId });
    const unitPrice = l.unitPrice ?? v.price_override ?? v.sale_price;
    assertInt(unitPrice, "unitPrice", { min: 0 });
    const discount = l.discount ?? 0;
    assertInt(discount, "discount", { min: 0, max: l.qty * unitPrice });
    out.push({ variantId: l.variantId, qty: l.qty, unitPrice, discount, avgCost: v.avg_cost });
  }
  const gross = subtotal(out) - lineDiscounts(out);
  if (invoiceDiscount > gross) throw new DomainError("discount_too_large", "The invoice discount is larger than the goods total", { max: gross });
  return out;
}
const sumByVariant = (xs: { variantId: string; qty: number }[]) => xs.reduce((m, l) => m.set(l.variantId, (m.get(l.variantId) ?? 0) + l.qty), new Map<string, number>());

// ---------- payments (shared by orders, returns and the payment sheet) ----------
export type PaymentInput = { method: Method | "store_credit"; amount: number; reference?: string; note?: string };
export type PaymentResult = { notes: { seq: number; of: number; amount: number; full: boolean }[]; remaining: number };

/** Inserts one incoming payment, allocates it to installments oldest-first, refreshes the order caches. FR-23/24/29. */
export async function addPaymentTx(c: Ctx, orderId: string, p: PaymentInput, s: Stamp): Promise<PaymentResult> {
  assertInt(p.amount, "amount", { min: 1 });
  requireMethod(p.method, true);
  const o = await one<{ status: OrderStatus; customer_id: string | null; total: number; paid: number; returned: number }>(c.db, `SELECT status, customer_id, total, paid, returned FROM orders WHERE id = ?`, [orderId]);
  if (!o) throw new DomainError("order_not_found", "Unknown order");
  if (o.status === "cancelled") throw new DomainError("order_cancelled", "A cancelled order takes no payments");
  const remaining = Math.max(0, o.total - o.returned - o.paid);
  if (p.amount > remaining) throw new DomainError("payment_exceeds_balance", "The payment is larger than the remaining balance", { remaining });
  if (p.method === "store_credit") {
    if (!o.customer_id) throw new DomainError("customer_required", "Store credit needs a customer");
    await adjustCredit(c, o.customer_id, -p.amount);
  }
  await c.db.exec(`INSERT INTO payment (id, order_id, customer_id, direction, method, amount, reference, note, received_at, business_date) VALUES (?, ?, ?, 'in', ?, ?, ?, ?, ?, ?)`,
    [c.newId(), orderId, o.customer_id, p.method, p.amount, p.reference ?? null, p.note ?? null, s.at, s.bd]);
  const insts = await c.db.query<{ id: string; seq: number; amount: number; paid_amount: number }>(`SELECT id, seq, amount, paid_amount FROM installment WHERE order_id = ? ORDER BY seq`, [orderId]);
  const al = allocate(insts.map((i) => ({ id: i.id, seq: i.seq, amount: i.amount, paid: i.paid_amount })), p.amount);
  for (const i of al.next) await c.db.exec(`UPDATE installment SET paid_amount = ? WHERE id = ?`, [i.paid, i.id]);
  await recomputeOrder(c, orderId);
  const after = (await one<{ total: number; paid: number; returned: number; status: OrderStatus }>(c.db, `SELECT total, paid, returned, status FROM orders WHERE id = ?`, [orderId]))!;
  return { notes: al.notes.map((n) => ({ ...n, of: insts.length })), remaining: Math.max(0, after.total - after.returned - after.paid) };
}
/** Refund payment (direction `refund`). `store_credit` also raises the customer's credit. */
export async function addRefundTx(c: Ctx, orderId: string, method: Method | "store_credit", amount: number, note: string, s: Stamp): Promise<void> {
  if (amount <= 0) return;
  const o = await one<{ customer_id: string | null }>(c.db, `SELECT customer_id FROM orders WHERE id = ?`, [orderId]);
  if (!o) throw new DomainError("order_not_found", "Unknown order");
  if (method === "store_credit") {
    if (!o.customer_id) throw new DomainError("customer_required", "Store credit needs a customer");
    await adjustCredit(c, o.customer_id, amount);
  }
  await c.db.exec(`INSERT INTO payment (id, order_id, customer_id, direction, method, amount, note, received_at, business_date) VALUES (?, ?, ?, 'refund', ?, ?, ?, ?, ?)`, [c.newId(), orderId, o.customer_id, method, amount, note, s.at, s.bd]);
}

async function orderIdOf(c: Ctx, number: number): Promise<string> {
  const o = await one<{ id: string }>(c.db, `SELECT id FROM orders WHERE number = ?`, [number]);
  if (!o) throw new DomainError("order_not_found", "Unknown order", { number });
  return o.id;
}

export async function recordPayment(ctx: Ctx, number: number, p: PaymentInput): Promise<PaymentResult> {
  return inTx(ctx, async (c) => addPaymentTx(c, await orderIdOf(c, number), p, await stamp(c)));
}

/** FR-25: void with a required reason; the allocation is taken back from the newest installments; credit is restored. */
export async function voidPayment(ctx: Ctx, number: number, paymentId: string, reason: string): Promise<void> {
  const r = requireText(reason, "reason_required", "A reason is required to void a payment");
  await inTx(ctx, async (c) => {
    const orderId = await orderIdOf(c, number);
    const p = await one<{ direction: "in" | "refund"; method: string; amount: number; voided_at: string | null; customer_id: string | null }>(c.db, `SELECT direction, method, amount, voided_at, customer_id FROM payment WHERE id = ? AND order_id = ?`, [paymentId, orderId]);
    if (!p) throw new DomainError("payment_not_found", "Unknown payment");
    if (p.voided_at) throw new DomainError("already_void", "Payment already voided");
    const s = await stamp(c);
    if (p.method === "store_credit" && p.customer_id) await adjustCredit(c, p.customer_id, p.direction === "in" ? p.amount : -p.amount);
    await c.db.exec(`UPDATE payment SET voided_at = ?, void_reason = ?, voided_business_date = ? WHERE id = ?`, [s.at, r, s.bd, paymentId]);
    if (p.direction === "in") {
      const insts = await c.db.query<{ id: string; seq: number; amount: number; paid_amount: number }>(`SELECT id, seq, amount, paid_amount FROM installment WHERE order_id = ? ORDER BY seq`, [orderId]);
      for (const i of deallocate(insts.map((x) => ({ id: x.id, seq: x.seq, amount: x.amount, paid: x.paid_amount })), p.amount)) await c.db.exec(`UPDATE installment SET paid_amount = ? WHERE id = ?`, [i.paid, i.id]);
    }
    await recomputeOrder(c, orderId);
  });
}

/** FR-28: replace the plan. 1..24 installments, amounts sum to the remaining balance, valid ISO due dates. */
export async function setInstallments(ctx: Ctx, number: number, plan: { due: string; amount: number }[]): Promise<void> {
  await inTx(ctx, async (c) => {
    const orderId = await orderIdOf(c, number);
    const o = (await one<{ status: OrderStatus; total: number; paid: number; returned: number }>(c.db, `SELECT status, total, paid, returned FROM orders WHERE id = ?`, [orderId]))!;
    if (o.status === "cancelled") throw new DomainError("order_cancelled", "A cancelled order has no installments");
    if (plan.length < 1 || plan.length > 24) throw new DomainError("bad_installment_count", "1 to 24 installments", { min: 1, max: 24 });
    const remaining = Math.max(0, o.total - o.returned - o.paid);
    let sum = 0;
    for (const i of plan) {
      assertInt(i.amount, "amount", { min: 1 });
      if (!isValidIsoDate(i.due)) throw new DomainError("bad_date", "Due date must be YYYY-MM-DD");
      sum += i.amount;
    }
    if (sum !== remaining) throw new DomainError("installments_sum_mismatch", "Installments must add up to the remaining balance", { remaining, sum });
    // A plan is replaced as a whole: the second place (with order lines of a `new` order) where rows are deleted.
    await c.db.exec(`DELETE FROM installment WHERE order_id = ?`, [orderId]);
    const sorted = plan.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    for (const [k, i] of sorted.entries()) await c.db.exec(`INSERT INTO installment (id, order_id, seq, due_date, amount, paid_amount) VALUES (?, ?, ?, ?, ?, 0)`, [c.newId(), orderId, k + 1, i.due, i.amount]);
  });
}
/** Default plan for the sheet (FR-28): N equal parts, +30/+60/... days from today (Tehran). */
export async function defaultInstallmentPlan(ctx: Ctx, number: number, n: number): Promise<{ due: string; amount: number }[]> {
  const o = await one<{ total: number; paid: number; returned: number }>(ctx.db, `SELECT total, paid, returned FROM orders WHERE number = ?`, [number]);
  if (!o) throw new DomainError("order_not_found", "Unknown order");
  assertInt(n, "n", { min: 1, max: 24 });
  return equalPlan(Math.max(0, o.total - o.returned - o.paid), n, tehranDate(ctx.now()));
}

// ---------- order lifecycle ----------
export async function createOrder(ctx: Ctx, input: NewOrderInput): Promise<number> {
  if (!SOURCES.includes(input.source)) throw new DomainError("bad_source", "Unknown order source");
  return inTx(ctx, async (c) => {
    const s = await stamp(c);
    const invoiceDiscount = input.invoiceDiscount ?? 0;
    const deliveryFee = input.deliveryFee ?? 0;
    const lines = await prepareLines(c, input.lines, invoiceDiscount, deliveryFee);
    const total = orderTotal(lines, invoiceDiscount, deliveryFee);
    const paidNow = (input.payments ?? []).filter((p) => p.amount > 0).reduce((a, p) => a + p.amount, 0);
    if (input.quick && paidNow < total && !input.customerId) throw new DomainError("customer_required_for_credit", "Choose a customer for a credit sale", { total, paid: paidNow });
    if (input.customerId && !(await one(c.db, `SELECT 1 FROM customer WHERE id = ?`, [input.customerId]))) throw new DomainError("customer_not_found", "Unknown customer");
    if (input.balanceDueDate && !isValidIsoDate(input.balanceDueDate)) throw new DomainError("bad_date", "Date must be YYYY-MM-DD");
    // Stock: an order reserves, a quick sale takes from the shelf; both check available stock (on_hand - reserved).
    await checkAvailability(c, sumByVariant(lines), input.confirmOversell);

    const number = (await one<{ n: number }>(c.db, `SELECT next_order_number AS n FROM settings WHERE id = 1`))!.n;
    await c.db.exec(`UPDATE settings SET next_order_number = next_order_number + 1 WHERE id = 1`);
    const id = c.newId();
    const quick = !!input.quick;
    await c.db.exec(
      `INSERT INTO orders (id, number, kind, source, customer_id, status, invoice_discount, delivery_fee, balance_due_date, notes, business_date, delivered_at, delivered_business_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, number, quick ? "quick_sale" : "order", input.source, input.customerId, quick ? "delivered" : "new", invoiceDiscount, deliveryFee, input.balanceDueDate ?? null, input.notes ?? "", s.bd, quick ? s.at : null, quick ? s.bd : null, s.at, s.at],
    );
    for (const [i, l] of lines.entries()) {
      const lineId = c.newId();
      await c.db.exec(`INSERT INTO order_line (id, order_id, line_no, variant_id, qty, unit_price, line_discount, unit_cost, sale_at, sale_business_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [lineId, id, i + 1, l.variantId, l.qty, l.unitPrice, l.discount, quick ? l.avgCost : null, quick ? s.at : null, quick ? s.bd : null]);
      if (quick) await moveStock(c, { variantId: l.variantId, type: "sale", onHand: -l.qty, unitCost: l.avgCost, refType: "order", refId: id }, s);
      else await moveStock(c, { variantId: l.variantId, type: "reserve", reserved: l.qty, refType: "order", refId: id }, s);
    }
    await recomputeOrder(c, id);
    for (const p of input.payments ?? []) if (p.amount > 0) await addPaymentTx(c, id, p, s);
    return number;
  });
}

/** FR-14: only while `new` (notes can still be changed afterwards). Reservations are diffed per variant. */
export async function updateOrder(ctx: Ctx, number: number, patch: Partial<Pick<NewOrderInput, "customerId" | "source" | "lines" | "invoiceDiscount" | "deliveryFee" | "notes" | "balanceDueDate" | "confirmOversell">>): Promise<void> {
  await inTx(ctx, async (c) => {
    const o = await one<{ id: string; status: OrderStatus; invoice_discount: number; delivery_fee: number; paid: number; returned: number }>(c.db, `SELECT id, status, invoice_discount, delivery_fee, paid, returned FROM orders WHERE number = ?`, [number]);
    if (!o) throw new DomainError("order_not_found", "Unknown order", { number });
    const s = await stamp(c);
    const onlyNotes = Object.keys(patch).every((k) => k === "notes");
    if (o.status !== "new" && !onlyNotes) throw new DomainError("order_not_editable", "Only a new order can be edited", { status: o.status });
    if (patch.source && !SOURCES.includes(patch.source)) throw new DomainError("bad_source", "Unknown order source");
    if (patch.customerId && !(await one(c.db, `SELECT 1 FROM customer WHERE id = ?`, [patch.customerId]))) throw new DomainError("customer_not_found", "Unknown customer");
    const invoiceDiscount = patch.invoiceDiscount ?? o.invoice_discount;
    const deliveryFee = patch.deliveryFee ?? o.delivery_fee;
    if (patch.lines || patch.invoiceDiscount !== undefined || patch.deliveryFee !== undefined) {
      const oldLines = await c.db.query<{ variant_id: string; qty: number; unit_price: number; line_discount: number }>(`SELECT variant_id, qty, unit_price, line_discount FROM order_line WHERE order_id = ? ORDER BY line_no`, [o.id]);
      const lines = patch.lines
        ? await prepareLines(c, patch.lines, invoiceDiscount, deliveryFee)
        : oldLines.map((l) => ({ variantId: l.variant_id, qty: l.qty, unitPrice: l.unit_price, discount: l.line_discount, avgCost: 0 }));
      if (!patch.lines) {
        const gross = subtotal(lines) - lineDiscounts(lines);
        assertInt(invoiceDiscount, "invoiceDiscount", { min: 0 });
        assertInt(deliveryFee, "deliveryFee", { min: 0 });
        if (invoiceDiscount > gross) throw new DomainError("discount_too_large", "The invoice discount is larger than the goods total", { max: gross });
      }
      const total = orderTotal(lines, invoiceDiscount, deliveryFee);
      if (total < o.paid) throw new DomainError("total_below_paid", "The new total is lower than what was already paid; refund first", { total, paid: o.paid });
      if (patch.lines) {
        const before = sumByVariant(oldLines.map((l) => ({ variantId: l.variant_id, qty: l.qty })));
        const after = sumByVariant(lines);
        const extra = new Map<string, number>();
        for (const [v, q] of after) if (q > (before.get(v) ?? 0)) extra.set(v, q - (before.get(v) ?? 0));
        await checkAvailability(c, extra, patch.confirmOversell);
        for (const v of new Set([...before.keys(), ...after.keys()])) {
          const d = (after.get(v) ?? 0) - (before.get(v) ?? 0);
          if (d > 0) await moveStock(c, { variantId: v, type: "reserve", reserved: d, refType: "order", refId: o.id }, s);
          else if (d < 0) await moveStock(c, { variantId: v, type: "release", reserved: d, refType: "order", refId: o.id }, s);
        }
        await c.db.exec(`DELETE FROM order_line WHERE order_id = ?`, [o.id]); // lines of a still-new order are rewritten; movements keep the history
        for (const [i, l] of lines.entries()) await c.db.exec(`INSERT INTO order_line (id, order_id, line_no, variant_id, qty, unit_price, line_discount) VALUES (?, ?, ?, ?, ?, ?, ?)`, [c.newId(), o.id, i + 1, l.variantId, l.qty, l.unitPrice, l.discount]);
      }
    }
    await c.db.exec(
      `UPDATE orders SET customer_id = ?, source = ?, invoice_discount = ?, delivery_fee = ?, notes = ?, balance_due_date = ?, updated_at = ? WHERE id = ?`,
      [patch.customerId !== undefined ? patch.customerId : (await one<{ customer_id: string | null }>(c.db, `SELECT customer_id FROM orders WHERE id = ?`, [o.id]))!.customer_id,
        patch.source ?? (await one<{ source: string }>(c.db, `SELECT source FROM orders WHERE id = ?`, [o.id]))!.source,
        invoiceDiscount, deliveryFee,
        patch.notes ?? (await one<{ notes: string }>(c.db, `SELECT notes FROM orders WHERE id = ?`, [o.id]))!.notes,
        patch.balanceDueDate !== undefined ? patch.balanceDueDate : (await one<{ b: string | null }>(c.db, `SELECT balance_due_date AS b FROM orders WHERE id = ?`, [o.id]))!.b,
        s.at, o.id],
    );
    await recomputeOrder(c, o.id);
  });
}

/** FR-13, A2: release the reservation, take the stock out, snapshot the cost; the sale counts on this Tehran day. No undo (decision A11). */
export async function deliverOrder(ctx: Ctx, number: number): Promise<void> {
  await inTx(ctx, async (c) => {
    const o = await one<{ id: string; status: OrderStatus }>(c.db, `SELECT id, status FROM orders WHERE number = ?`, [number]);
    if (!o) throw new DomainError("order_not_found", "Unknown order", { number });
    if (o.status !== "new") throw new DomainError("order_not_new", "Only a new order can be delivered", { status: o.status });
    const s = await stamp(c);
    const lines = await c.db.query<{ id: string; variant_id: string; qty: number; avg_cost: number }>(`SELECT l.id, l.variant_id, l.qty, v.avg_cost FROM order_line l JOIN variant v ON v.id = l.variant_id WHERE l.order_id = ? ORDER BY l.line_no`, [o.id]);
    for (const l of lines) {
      await moveStock(c, { variantId: l.variant_id, type: "release", reserved: -l.qty, refType: "order", refId: o.id }, s);
      await moveStock(c, { variantId: l.variant_id, type: "sale", onHand: -l.qty, unitCost: l.avg_cost, refType: "order", refId: o.id }, s);
      await c.db.exec(`UPDATE order_line SET unit_cost = ?, sale_at = ?, sale_business_date = ? WHERE id = ?`, [l.avg_cost, s.at, s.bd, l.id]);
    }
    await c.db.exec(`UPDATE orders SET status = 'delivered', delivered_at = ?, delivered_business_date = ?, updated_at = ? WHERE id = ?`, [s.at, s.bd, s.at, o.id]);
  });
}

/** FR-14: only a `new` order; payments must be refunded or turned into customer credit first. */
export async function cancelOrder(ctx: Ctx, number: number, reason: string, refundTo: "refund" | "credit" | null, refundMethod: Method = "cash"): Promise<void> {
  const why = requireText(reason, "reason_required", "A cancellation reason is required");
  await inTx(ctx, async (c) => {
    const o = await one<{ id: string; status: OrderStatus; paid: number; customer_id: string | null }>(c.db, `SELECT id, status, paid, customer_id FROM orders WHERE number = ?`, [number]);
    if (!o) throw new DomainError("order_not_found", "Unknown order", { number });
    if (o.status !== "new") throw new DomainError("order_not_new", "Only a new order can be cancelled", { status: o.status });
    if (o.paid > 0 && !refundTo) throw new DomainError("refund_required", "Refund the payments or turn them into customer credit first", { paid: o.paid });
    const s = await stamp(c);
    const lines = await c.db.query<{ variant_id: string; qty: number }>(`SELECT variant_id, qty FROM order_line WHERE order_id = ? ORDER BY line_no`, [o.id]);
    for (const l of lines) await moveStock(c, { variantId: l.variant_id, type: "release", reserved: -l.qty, refType: "order", refId: o.id }, s);
    if (o.paid > 0) await addRefundTx(c, o.id, refundTo === "credit" ? "store_credit" : refundMethod, o.paid, "cancel", s);
    await c.db.exec(`UPDATE orders SET status = 'cancelled', cancel_reason = ?, cancelled_at = ?, updated_at = ? WHERE id = ?`, [why, s.at, s.at, o.id]);
    await recomputeOrder(c, o.id);
  });
}

// ---------- reading ----------
export type OrderLineView = { id: string; lineNo: number; variantId: string; productId: string; productName: string; size: string; color: string; qty: number; unitPrice: number; discount: number; unitCost: number | null; returnedQty: number; exchangeReturnId: string | null };
export type PaymentView = { id: string; at: string; date: string; method: Method | "store_credit"; amount: number; refund: boolean; ref?: string; note?: string; void?: { reason: string; at: string; date: string | null } };
export type InstallmentView = { id: string; n: number; of: number; due: string; amount: number; paid: number };
export type ReturnView = { id: string; at: string; date: string; kind: "return" | "exchange"; refundMethod: string; returnValue: number; refundAmount: number; reason: string; lines: { orderLineId: string; variantId: string; qty: number; refund: number; restock: boolean }[] };
export type OrderView = {
  id: string; number: number; quick: boolean; source: Source; customerId: string | null; status: OrderStatus; payStatus: PayStatus | null;
  /** business date (YYYY-MM-DD, Tehran) the order was entered / delivered */ date: string; deliveredDate: string | null; createdAt: string; deliveredAt: string | null; cancelledAt: string | null; cancelReason: string | null;
  notes: string; invoiceDiscount: number; deliveryFee: number; balanceDueDate: string | null;
  lines: OrderLineView[]; payments: PaymentView[]; installments: InstallmentView[]; returns: ReturnView[];
  totals: { subtotal: number; lineDiscount: number; total: number; returned: number; paid: number; remaining: number };
};
type ODb = { id: string; number: number; kind: string; source: Source; customer_id: string | null; status: OrderStatus; payment_status: PayStatus; invoice_discount: number; delivery_fee: number; total: number; paid: number; returned: number; balance_due_date: string | null; notes: string; cancel_reason: string | null; business_date: string; delivered_at: string | null; delivered_business_date: string | null; cancelled_at: string | null; created_at: string };

export const remainingOf = (o: { status: OrderStatus; total: number; returned: number; paid: number }) => (o.status === "cancelled" ? 0 : Math.max(0, o.total - o.returned - o.paid));

export async function getOrder(ctx: Ctx, number: number): Promise<OrderView | null> {
  const o = await one<ODb>(ctx.db, `SELECT * FROM orders WHERE number = ?`, [number]);
  if (!o) return null;
  const lines = await ctx.db.query<{ id: string; line_no: number; variant_id: string; pid: string; pname: string; size: string; colour: string; qty: number; unit_price: number; line_discount: number; unit_cost: number | null; exchange_return_id: string | null; rq: number }>(
    `SELECT l.id, l.line_no, l.variant_id, p.id AS pid, p.name AS pname, v.size, v.colour, l.qty, l.unit_price, l.line_discount, l.unit_cost, l.exchange_return_id,
            COALESCE((SELECT SUM(rl.qty) FROM return_line rl WHERE rl.order_line_id = l.id), 0) AS rq
     FROM order_line l JOIN variant v ON v.id = l.variant_id JOIN product p ON p.id = v.product_id WHERE l.order_id = ? ORDER BY l.line_no`, [o.id]);
  const pays = await ctx.db.query<{ id: string; received_at: string; business_date: string; method: Method | "store_credit"; amount: number; direction: string; reference: string | null; note: string | null; voided_at: string | null; void_reason: string | null; voided_business_date: string | null }>(`SELECT * FROM payment WHERE order_id = ? ORDER BY received_at, rowid`, [o.id]);
  const insts = await ctx.db.query<{ id: string; seq: number; due_date: string; amount: number; paid_amount: number }>(`SELECT * FROM installment WHERE order_id = ? ORDER BY seq`, [o.id]);
  const rets = await ctx.db.query<{ id: string; at: string; business_date: string; kind: "return" | "exchange"; refund_method: string; return_value: number; refund_amount: number; reason: string }>(`SELECT * FROM returns WHERE order_id = ? ORDER BY at, rowid`, [o.id]);
  const rlines = await ctx.db.query<{ return_id: string; order_line_id: string; variant_id: string; qty: number; restock: number; refund_amount: number }>(`SELECT rl.return_id, rl.order_line_id, l.variant_id, rl.qty, rl.restock, rl.refund_amount FROM return_line rl JOIN order_line l ON l.id = rl.order_line_id WHERE l.order_id = ? ORDER BY rl.rowid`, [o.id]);
  const lineViews: OrderLineView[] = lines.map((l) => ({ id: l.id, lineNo: l.line_no, variantId: l.variant_id, productId: l.pid, productName: l.pname, size: l.size, color: l.colour, qty: l.qty, unitPrice: l.unit_price, discount: l.line_discount, unitCost: l.unit_cost, returnedQty: l.rq, exchangeReturnId: l.exchange_return_id }));
  return {
    id: o.id, number: o.number, quick: o.kind === "quick_sale", source: o.source, customerId: o.customer_id, status: o.status, payStatus: o.status === "cancelled" ? null : o.payment_status,
    date: o.business_date, deliveredDate: o.delivered_business_date, createdAt: o.created_at, deliveredAt: o.delivered_at, cancelledAt: o.cancelled_at, cancelReason: o.cancel_reason,
    notes: o.notes, invoiceDiscount: o.invoice_discount, deliveryFee: o.delivery_fee, balanceDueDate: o.balance_due_date,
    lines: lineViews,
    payments: pays.map((p) => ({ id: p.id, at: p.received_at, date: p.business_date, method: p.method, amount: p.amount, refund: p.direction === "refund", ref: p.reference ?? undefined, note: p.note ?? undefined, void: p.voided_at ? { reason: p.void_reason!, at: p.voided_at, date: p.voided_business_date } : undefined })),
    installments: insts.map((i) => ({ id: i.id, n: i.seq, of: insts.length, due: i.due_date, amount: i.amount, paid: i.paid_amount })),
    returns: rets.map((r) => ({ id: r.id, at: r.at, date: r.business_date, kind: r.kind, refundMethod: r.refund_method, returnValue: r.return_value, refundAmount: r.refund_amount, reason: r.reason, lines: rlines.filter((x) => x.return_id === r.id).map((x) => ({ orderLineId: x.order_line_id, variantId: x.variant_id, qty: x.qty, refund: x.refund_amount, restock: !!x.restock })) })),
    totals: { subtotal: subtotal(lineViews.map((l) => ({ qty: l.qty, unitPrice: l.unitPrice, discount: l.discount }))), lineDiscount: lineDiscounts(lineViews.map((l) => ({ qty: l.qty, unitPrice: l.unitPrice, discount: l.discount }))), total: o.total, returned: o.returned, paid: o.paid, remaining: remainingOf(o) },
  };
}

export type OrderListItem = { number: number; customerId: string | null; customerName: string | null; source: Source; quick: boolean; status: OrderStatus; payStatus: PayStatus | null; date: string; total: number; paid: number; remaining: number; lineCount: number };
export type OrderTab = "open" | "delivered" | "cancelled" | "all";
/**
 * The orders list (S04), keyset-paged by order number DESC (indexed). Tabs per v5: "open" = new, or delivered but not fully paid;
 * "delivered" = all delivered; "cancelled". Pass the last row's number as `before` for the next page.
 */
export function listOrdersSql(opts: { tab?: OrderTab; source?: Source; customerId?: string; before?: number; limit?: number } = {}): { sql: string; params: unknown[] } {
  const where: string[] = [];
  const params: unknown[] = [];
  const tab = opts.tab ?? "all";
  // The open tab is served by the partial index idx_orders_open (same expression); without the hint SQLite picks a MULTI-INDEX OR
  // that reads every delivered order and sorts them (measured: it does not scale to 100,000 orders).
  if (tab === "open") where.push(`(o.status = 'new' OR (o.status = 'delivered' AND o.payment_status <> 'paid'))`);
  else if (tab !== "all") { where.push(`o.status = ?`); params.push(tab); }
  if (opts.source) { where.push("o.source = ?"); params.push(opts.source); }
  if (opts.customerId) { where.push("o.customer_id = ?"); params.push(opts.customerId); }
  if (opts.before !== undefined) { where.push("o.number < ?"); params.push(opts.before); }
  const from = tab === "open" ? "orders o INDEXED BY idx_orders_open" : "orders o";
  return {
    sql: `SELECT o.*, c.name AS cname, (SELECT COUNT(*) FROM order_line l WHERE l.order_id = o.id) AS n
     FROM ${from} LEFT JOIN customer c ON c.id = o.customer_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY o.number DESC LIMIT ?`,
    params: [...params, opts.limit ?? 50],
  };
}
export async function listOrders(ctx: Ctx, opts: { tab?: OrderTab; source?: Source; customerId?: string; before?: number; limit?: number } = {}): Promise<OrderListItem[]> {
  const q = listOrdersSql(opts);
  const rows = await ctx.db.query<ODb & { cname: string | null; n: number }>(q.sql, q.params);
  return rows.map((o) => ({ number: o.number, customerId: o.customer_id, customerName: o.cname, source: o.source, quick: o.kind === "quick_sale", status: o.status, payStatus: o.status === "cancelled" ? null : o.payment_status, date: o.business_date, total: o.total, paid: o.paid, remaining: remainingOf(o), lineCount: o.n }));
}

export type DueInstallment = { id: string; orderNumber: number; customerId: string | null; customerName: string | null; n: number; of: number; due: string; amount: number; paid: number; /** < 0 overdue, 0 today, > 0 future (days) */ days: number };
/** S20 / Home: unpaid installments of delivered orders due on or before `until` (default today + 7 days, Tehran). */
export async function dueInstallments(ctx: Ctx, opts: { until?: string } = {}): Promise<DueInstallment[]> {
  const today = tehranDate(ctx.now());
  const until = opts.until ?? addDaysIso(today, 7);
  const rows = await ctx.db.query<{ id: string; number: number; customer_id: string | null; cname: string | null; seq: number; due_date: string; amount: number; paid_amount: number; of: number }>(
    `SELECT i.id, o.number, o.customer_id, c.name AS cname, i.seq, i.due_date, i.amount, i.paid_amount, (SELECT COUNT(*) FROM installment x WHERE x.order_id = i.order_id) AS of
     FROM installment i JOIN orders o ON o.id = i.order_id LEFT JOIN customer c ON c.id = o.customer_id
     WHERE i.paid_amount < i.amount AND i.due_date <= ? AND o.status = 'delivered' ORDER BY i.due_date, o.number, i.seq`, [until]);
  const dn = (d: string) => Math.floor(Date.parse(`${d}T00:00:00.000Z`) / 86_400_000);
  return rows.map((r) => ({ id: r.id, orderNumber: r.number, customerId: r.customer_id, customerName: r.cname, n: r.seq, of: r.of, due: r.due_date, amount: r.amount, paid: r.paid_amount, days: dn(r.due_date) - dn(today) }));
}
