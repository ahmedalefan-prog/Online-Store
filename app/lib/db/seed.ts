// Loads the prototype fixtures (Persian names, barcodes, numbers) into an EMPTY, migrated database through plain SQL, so the
// web/preview build and the tests start from the same demo data. Stock caches are derived from movements (an opening
// balance movement makes the final on-hand/reserved equal the fixtures), so NFR-12 holds from the first row.
import { CUSTOMERS, SUPPLIERS } from "../fixtures/customers";
import { EXPENSE_CATEGORIES, EXPENSES } from "../fixtures/expenses";
import { NEXT_ORDER_NUMBER, ORDERS } from "../fixtures/orders";
import { CATEGORIES, PRODUCTS } from "../fixtures/products";
import { PURCHASES } from "../fixtures/purchases";
import { DAY, SHOP } from "../fixtures/shop";
import { solarToIso, tehranInstant } from "../domain/dates";
import { normalisePhone, normaliseSearch, phoneKey } from "../domain/normalise";
import { spreadExtraCosts } from "../domain/pricing";
import { setAppLock, setPin, setSetupComplete } from "./repositories/deviceLocal";
import { type Ctx, inTx, recomputeOrder } from "./repositories/shared";

const CREATED = "2026-08-01T08:00:00.000Z";
type Mv = { variantId: string; type: string; oh: number; rs: number; cost: number | null; refType: string; refId: string; at: string; bd: string; reason?: string };

export type SeedSummary = { products: number; variants: number; customers: number; suppliers: number; orders: number; purchases: number; expenses: number; closes: number };

export async function seedDemo(ctx: Ctx, opts: { device?: boolean } = {}): Promise<SeedSummary> {
  const existing = await ctx.db.query<{ n: number }>(`SELECT (SELECT COUNT(*) FROM product) + (SELECT COUNT(*) FROM orders) + (SELECT COUNT(*) FROM customer) AS n`);
  if (existing[0].n > 0) throw new Error("seedDemo needs an empty database");
  const summary = await inTx(ctx, async (c) => {
    const db = c.db;
    const iso = (solar: string, hhmm = "10:00") => tehranInstant(solarToIso(solar), hhmm);
    const day = (solar: string) => solarToIso(solar);

    await db.exec(
      `UPDATE settings SET shop_name = ?, shop_phone = ?, shop_address = ?, invoice_footer = ?, last_backup_at = ?, last_backup_kind = 'full', last_full_backup_at = ?, next_order_number = ?, next_purchase_number = 5, next_barcode_number = 1000, updated_at = ? WHERE id = 1`,
      [SHOP.name, SHOP.phone, SHOP.address, SHOP.footer, iso(SHOP.lastBackup), iso(SHOP.lastBackup), NEXT_ORDER_NUMBER, CREATED],
    );

    // categories + size systems (one system per distinct kind/values)
    const sys = new Map<string, string>();
    for (const cat of CATEGORIES) {
      const key = `${cat.system}|${JSON.stringify(cat.sizes)}`;
      if (!sys.has(key)) {
        const id = `ss-${sys.size + 1}`;
        sys.set(key, id);
        await db.exec(`INSERT INTO size_system (id, name, kind, values_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [id, cat.sizes.join(" / "), cat.system, JSON.stringify(cat.sizes), CREATED, CREATED]);
      }
      await db.exec(`INSERT INTO category (id, name, size_system_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`, [cat.id, cat.name, sys.get(key)!, CREATED, CREATED]);
    }

    // products and variants (stock arrives through movements below)
    const avgCostOf = new Map<string, number>();
    let variants = 0;
    for (const p of PRODUCTS) {
      await db.exec(`INSERT INTO product (id, name, category_id, sale_price, notes, search_text, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [p.id, p.name, p.categoryId, p.price, p.notes ?? "", normaliseSearch(p.name), p.archived ? CREATED : null, CREATED, CREATED]);
      for (const v of p.variants) {
        variants++;
        avgCostOf.set(v.id, p.avgCost);
        await db.exec(`INSERT INTO variant (id, product_id, size, colour, price_override, barcode, avg_cost, low_stock_threshold, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [v.id, p.id, v.size, v.color, v.priceOverride ?? null, v.barcode, p.avgCost, v.threshold === p.defaultThreshold ? null : v.threshold, CREATED, CREATED]);
      }
    }
    for (const cu of CUSTOMERS) {
      const phone = normalisePhone(cu.phone);
      await db.exec(`INSERT INTO customer (id, name, phone, phone_key, city, address, notes, credit_balance, search_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [cu.id, cu.name, phone, phone ? phoneKey(phone) : null, cu.city ?? "", cu.address ?? "", cu.notes ?? "", cu.credit, normaliseSearch(`${cu.name} ${cu.city ?? ""}`), CREATED, CREATED]);
    }
    for (const s of SUPPLIERS) await db.exec(`INSERT INTO supplier (id, name, phone, focus, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [s.id, s.name, normalisePhone(s.phone) ?? s.phone, s.focus, CREATED, CREATED]);
    const ecId = new Map<string, string>();
    for (const [i, name] of EXPENSE_CATEGORIES.entries()) {
      ecId.set(name, `ec-${i + 1}`);
      await db.exec(`INSERT INTO expense_category (id, name, sort_order) VALUES (?, ?, ?)`, [`ec-${i + 1}`, name, i + 1]);
    }

    const mvs: Mv[] = [];
    // orders
    for (const o of ORDERS) {
      const oid = `o-${o.number}`;
      const created = iso(o.date, "10:00");
      const delivered = o.status === "delivered" ? (o.deliveredAt ?? o.date) : null;
      await db.exec(
        `INSERT INTO orders (id, number, kind, source, customer_id, status, invoice_discount, delivery_fee, notes, cancel_reason, business_date, delivered_at, delivered_business_date, cancelled_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [oid, o.number, o.quick ? "quick_sale" : "order", o.source, o.customerId, o.status, o.invoiceDiscount, o.deliveryFee, o.notes ?? "", o.cancelReason ?? null, day(o.date),
          delivered ? iso(delivered, "12:00") : null, delivered ? day(delivered) : null, o.status === "cancelled" ? iso(o.date, "15:00") : null, created, created],
      );
      const lineId = new Map<string, string>();
      for (const [i, l] of o.lines.entries()) {
        const id = `${oid}-l${i + 1}`;
        if (!lineId.has(l.variantId)) lineId.set(l.variantId, id);
        const cost = delivered ? (avgCostOf.get(l.variantId) ?? 0) : null;
        await db.exec(`INSERT INTO order_line (id, order_id, line_no, variant_id, qty, unit_price, line_discount, unit_cost, sale_at, sale_business_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, oid, i + 1, l.variantId, l.qty, l.unitPrice, l.discount, cost, delivered ? iso(delivered, "12:00") : null, delivered ? day(delivered) : null]);
        const at = created;
        if (o.quick) mvs.push({ variantId: l.variantId, type: "sale", oh: -l.qty, rs: 0, cost, refType: "order", refId: oid, at: iso(o.date, "12:00"), bd: day(o.date) });
        else {
          mvs.push({ variantId: l.variantId, type: "reserve", oh: 0, rs: l.qty, cost: null, refType: "order", refId: oid, at, bd: day(o.date) });
          if (o.status === "cancelled") mvs.push({ variantId: l.variantId, type: "release", oh: 0, rs: -l.qty, cost: null, refType: "order", refId: oid, at: iso(o.date, "15:00"), bd: day(o.date) });
          if (delivered) {
            mvs.push({ variantId: l.variantId, type: "release", oh: 0, rs: -l.qty, cost: null, refType: "order", refId: oid, at: iso(delivered, "12:00"), bd: day(delivered) });
            mvs.push({ variantId: l.variantId, type: "sale", oh: -l.qty, rs: 0, cost, refType: "order", refId: oid, at: iso(delivered, "12:00"), bd: day(delivered) });
          }
        }
      }
      for (const p of o.payments) {
        await db.exec(`INSERT INTO payment (id, order_id, customer_id, direction, method, amount, reference, note, received_at, business_date, voided_at, void_reason, voided_business_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [p.id, oid, o.customerId, p.refund ? "refund" : "in", p.method, p.amount, p.ref ?? null, p.note ?? null, iso(p.date, "13:00"), day(p.date), p.void ? iso(p.void.date, "16:00") : null, p.void?.reason ?? null, p.void ? day(p.void.date) : null]);
      }
      for (const i of o.installments) await db.exec(`INSERT INTO installment (id, order_id, seq, due_date, amount, paid_amount) VALUES (?, ?, ?, ?, ?, ?)`, [`${oid}-i${i.n}`, oid, i.n, day(i.due), i.amount, i.paid]);
      for (const [k, r] of o.returns.entries()) {
        const rid = `${oid}-r${k + 1}`;
        const method = r.refundMethod === "credit" ? "store_credit" : r.refundMethod;
        await db.exec(`INSERT INTO returns (id, order_id, kind, refund_method, return_value, refund_amount, reason, at, business_date) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?)`, [rid, oid, r.kind, method, r.amount, r.amount, iso(r.date, "13:00"), day(r.date)]);
        for (const [j, rl] of r.lines.entries()) {
          await db.exec(`INSERT INTO return_line (id, return_id, order_line_id, qty, restock, refund_amount) VALUES (?, ?, ?, ?, ?, ?)`, [`${rid}-l${j + 1}`, rid, lineId.get(rl.variantId)!, rl.qty, rl.restock, rl.refund]);
          if (rl.restock) mvs.push({ variantId: rl.variantId, type: "return_in", oh: rl.qty, rs: 0, cost: avgCostOf.get(rl.variantId) ?? 0, refType: "return", refId: rid, at: iso(r.date, "13:00"), bd: day(r.date) });
        }
      }
    }
    // purchases
    for (const pu of PURCHASES) {
      const shares = spreadExtraCosts(pu.lines.map((l) => l.qty * l.unitCost), pu.extra);
      const total = pu.lines.reduce((a, l) => a + l.qty * l.unitCost, 0) + pu.extra;
      await db.exec(`INSERT INTO purchase (id, number, supplier_id, kind, extra_costs, extra_note, payment_method, total, received_at, business_date) VALUES (?, ?, ?, 'purchase', ?, ?, ?, ?, ?, ?)`,
        [pu.id, Number(pu.id.slice(3)), pu.supplierId, pu.extra, pu.extraNote ?? "", pu.method, total, iso(pu.date, "11:00"), day(pu.date)]);
      for (const [i, l] of pu.lines.entries()) {
        const cost = l.qty * l.unitCost + shares[i];
        await db.exec(`INSERT INTO purchase_line (id, purchase_id, variant_id, qty, unit_cost, extra_share, line_cost) VALUES (?, ?, ?, ?, ?, ?, ?)`, [`${pu.id}-l${i + 1}`, pu.id, l.variantId, l.qty, l.unitCost, shares[i], cost]);
        mvs.push({ variantId: l.variantId, type: "purchase", oh: l.qty, rs: 0, cost: Math.round(cost / l.qty), refType: "purchase", refId: pu.id, at: iso(pu.date, "11:00"), bd: day(pu.date) });
      }
    }
    for (const e of EXPENSES)
      await db.exec(`INSERT INTO expense (id, category_id, amount, method, expense_date, business_date, note, created_at, voided_at, void_reason, voided_business_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [e.id, ecId.get(e.category)!, e.amount, e.method, day(e.date), day(e.date), e.note, iso(e.date, "14:00"), e.void ? iso(e.date, "15:00") : null, e.void ?? null, e.void ? day(e.date) : null]);

    // stock: opening balance so that the final caches equal the fixtures
    const sum = new Map<string, { oh: number; rs: number }>();
    for (const m of mvs) {
      const s = sum.get(m.variantId) ?? { oh: 0, rs: 0 };
      sum.set(m.variantId, { oh: s.oh + m.oh, rs: s.rs + m.rs });
    }
    const opening = "2026-07-01T08:00:00.000Z";
    for (const p of PRODUCTS)
      for (const v of p.variants) {
        const s = sum.get(v.id) ?? { oh: 0, rs: 0 };
        const dOh = v.onHand - s.oh;
        const dRs = v.reserved - s.rs;
        if (dOh !== 0 || dRs !== 0) mvs.push({ variantId: v.id, type: "adjust", oh: dOh, rs: dRs, cost: p.avgCost, refType: "adjustment", refId: "opening", at: opening, bd: "2026-07-01", reason: "opening" });
        await db.exec(`UPDATE variant SET on_hand = ?, reserved = ? WHERE id = ?`, [v.onHand, v.reserved, v.id]);
      }
    mvs.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    for (const [i, m] of mvs.entries())
      await db.exec(`INSERT INTO stock_movement (id, variant_id, type, qty_on_hand_delta, qty_reserved_delta, unit_cost, ref_type, ref_id, reason, at, business_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [`mv-${String(i + 1).padStart(5, "0")}`, m.variantId, m.type, m.oh, m.rs, m.cost, m.refType, m.refId, m.reason ?? null, m.at, m.bd]);

    for (const o of ORDERS) await recomputeOrder(c, `o-${o.number}`);

    for (const d of DAY.pastCloses)
      await db.exec(`INSERT INTO day_close (id, business_date, opening_cash, expected_cash, counted_cash, cash_taken_out, difference_note, totals_snapshot, closed_at) VALUES (?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
        [`dc-${d.date}`, day(d.date), SHOP.openingCash, d.expected, d.counted, d.counted - SHOP.openingCash, d.note ?? "", iso(d.date, "21:40")]);

    return { products: PRODUCTS.length, variants, customers: CUSTOMERS.length, suppliers: SUPPLIERS.length, orders: ORDERS.length, purchases: PURCHASES.length, expenses: EXPENSES.length, closes: DAY.pastCloses.length };
  });
  if (opts.device) {
    await setPin(ctx, SHOP.pin);
    await setSetupComplete(ctx, true);
    await setAppLock(ctx, true);
  }
  return summary;
}
