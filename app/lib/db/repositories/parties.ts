import { toIso } from "../../domain/dates";
import { DomainError, assertInt } from "../../domain/errors";
import { displayPhone, normalisePhone, normaliseSearch, phoneKey } from "../../domain/normalise";
import { type Ctx, inTx, one, requireText, stamp } from "./shared";

export type CustomerRow = { id: string; name: string; phone?: string; city?: string; address?: string; notes?: string; credit: number; archived: boolean; reminders: string[] };
type CDb = { id: string; name: string; phone: string | null; city: string; address: string; notes: string; credit_balance: number; archived_at: string | null };
const mapC = (r: CDb, reminders: string[] = []): CustomerRow => ({
  id: r.id, name: r.name, phone: displayPhone(r.phone), city: r.city || undefined, address: r.address || undefined, notes: r.notes || undefined,
  credit: r.credit_balance, archived: !!r.archived_at, reminders,
});
const searchText = (name: string, city: string) => normaliseSearch(`${name} ${city}`);

export async function findCustomerByPhone(ctx: Ctx, phone: string): Promise<CustomerRow | null> {
  const e164 = normalisePhone(phone);
  if (!e164) return null;
  const r = await one<CDb>(ctx.db, `SELECT * FROM customer WHERE phone = ?`, [e164]);
  return r ? mapC(r) : null;
}

/** FR-26: name required, phone unique when present. A taken phone throws `phone_taken` with the existing customer id so the UI can offer it. */
export async function addCustomer(ctx: Ctx, name: string, phone?: string, extra: { city?: string; address?: string; notes?: string } = {}): Promise<CustomerRow> {
  const n = requireText(name, "name_required", "Customer name is required");
  return inTx(ctx, async (c) => {
    const e164 = phone?.trim() ? normalisePhone(phone) : null;
    if (phone?.trim() && !e164) throw new DomainError("bad_phone", "Phone number is not valid");
    if (e164) {
      const ex = await one<{ id: string }>(c.db, `SELECT id FROM customer WHERE phone = ?`, [e164]);
      if (ex) throw new DomainError("phone_taken", "A customer with this phone exists", { existingId: ex.id });
    }
    const at = toIso(c.now());
    const id = c.newId();
    await c.db.exec(`INSERT INTO customer (id, name, phone, phone_key, city, address, notes, search_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, n, e164, e164 ? phoneKey(e164) : null, extra.city ?? "", extra.address ?? "", extra.notes ?? "", searchText(n, extra.city ?? ""), at, at]);
    return mapC((await one<CDb>(c.db, `SELECT * FROM customer WHERE id = ?`, [id]))!);
  });
}

export async function updateCustomer(ctx: Ctx, id: string, patch: Partial<Pick<CustomerRow, "name" | "phone" | "city" | "address" | "notes">>): Promise<void> {
  await inTx(ctx, async (c) => {
    const cur = await one<CDb>(c.db, `SELECT * FROM customer WHERE id = ?`, [id]);
    if (!cur) throw new DomainError("customer_not_found", "Unknown customer");
    const name = patch.name !== undefined ? requireText(patch.name, "name_required", "Customer name is required") : cur.name;
    let phone = cur.phone;
    if (patch.phone !== undefined) {
      phone = patch.phone?.trim() ? normalisePhone(patch.phone) : null;
      if (patch.phone?.trim() && !phone) throw new DomainError("bad_phone", "Phone number is not valid");
      if (phone) {
        const ex = await one<{ id: string }>(c.db, `SELECT id FROM customer WHERE phone = ? AND id <> ?`, [phone, id]);
        if (ex) throw new DomainError("phone_taken", "A customer with this phone exists", { existingId: ex.id });
      }
    }
    const city = patch.city ?? cur.city;
    await c.db.exec(`UPDATE customer SET name = ?, phone = ?, phone_key = ?, city = ?, address = ?, notes = ?, search_text = ?, updated_at = ? WHERE id = ?`,
      [name, phone, phone ? phoneKey(phone) : null, city, patch.address ?? cur.address, patch.notes ?? cur.notes, searchText(name, city), toIso(c.now()), id]);
  });
}
export async function archiveCustomer(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  await ctx.db.exec(`UPDATE customer SET archived_at = ?, updated_at = ? WHERE id = ?`, [archived ? toIso(ctx.now()) : null, toIso(ctx.now()), id]);
}

/** Solar-date strings are a UI concern: reminders are returned as ISO business dates. */
export async function getCustomer(ctx: Ctx, id: string): Promise<(CustomerRow & { debt: number }) | null> {
  const r = await one<CDb>(ctx.db, `SELECT * FROM customer WHERE id = ?`, [id]);
  if (!r) return null;
  const rem = await ctx.db.query<{ d: string }>(`SELECT business_date AS d FROM customer_reminder WHERE customer_id = ? ORDER BY prepared_at`, [id]);
  return { ...mapC(r, rem.map((x) => x.d)), debt: await customerDebt(ctx, id) };
}
/** Debt = sum of the remaining balance of the customer's delivered orders (prototype rule). */
export async function customerDebt(ctx: Ctx, id: string): Promise<number> {
  return (await one<{ v: number }>(ctx.db, `SELECT COALESCE(SUM(MAX(0, total - returned - paid)), 0) AS v FROM orders WHERE customer_id = ? AND status = 'delivered'`, [id]))!.v;
}

export type CustomerListItem = CustomerRow & { debt: number };
export async function listCustomers(ctx: Ctx, opts: { q?: string; debtOnly?: boolean; archived?: boolean; after?: { name: string; id: string }; limit?: number } = {}): Promise<CustomerListItem[]> {
  const where = [opts.archived ? "c.archived_at IS NOT NULL" : "c.archived_at IS NULL"];
  const params: unknown[] = [];
  if (opts.q?.trim()) {
    const q = normaliseSearch(opts.q);
    const key = phoneKey(opts.q);
    where.push(`(c.search_text LIKE ? ${key.length >= 3 ? "OR c.phone_key LIKE ?" : ""})`);
    params.push(`%${q}%`);
    if (key.length >= 3) params.push(`%${key}%`);
  }
  if (opts.after) { where.push("(c.name > ? OR (c.name = ? AND c.id > ?))"); params.push(opts.after.name, opts.after.name, opts.after.id); }
  const rows = await ctx.db.query<CDb & { debt: number }>(
    `SELECT c.*, COALESCE((SELECT SUM(MAX(0, o.total - o.returned - o.paid)) FROM orders o WHERE o.customer_id = c.id AND o.status = 'delivered'), 0) AS debt
     FROM customer c WHERE ${where.join(" AND ")} ${opts.debtOnly ? "AND debt > 0" : ""} ORDER BY c.name, c.id LIMIT ?`,
    [...params, opts.limit ?? 50],
  );
  return rows.map((r) => ({ ...mapC(r), debt: r.debt }));
}
export const customerCount = async (ctx: Ctx) => (await one<{ n: number }>(ctx.db, `SELECT COUNT(*) AS n FROM customer WHERE archived_at IS NULL`))!.n;

/** FR-31: logs that the owner prepared a WhatsApp reminder (the app never sends anything). */
export async function markReminder(ctx: Ctx, customerId: string, installmentId?: string | null): Promise<void> {
  const s = await stamp(ctx);
  await ctx.db.exec(`INSERT INTO customer_reminder (id, customer_id, installment_id, prepared_at, business_date) VALUES (?, ?, ?, ?, ?)`, [ctx.newId(), customerId, installmentId ?? null, s.at, s.bd]);
}

/** Store credit held by a customer (from returns/cancellations). Never negative (CHECK). */
export async function adjustCredit(c: Ctx, customerId: string, delta: number): Promise<void> {
  assertInt(delta, "credit delta");
  const cur = await one<{ credit_balance: number }>(c.db, `SELECT credit_balance FROM customer WHERE id = ?`, [customerId]);
  if (!cur) throw new DomainError("customer_not_found", "Unknown customer");
  if (cur.credit_balance + delta < 0) throw new DomainError("insufficient_credit", "Not enough store credit", { available: cur.credit_balance });
  await c.db.exec(`UPDATE customer SET credit_balance = credit_balance + ?, updated_at = ? WHERE id = ?`, [delta, toIso(c.now()), customerId]);
}

// ---------- suppliers ----------
export type SupplierRow = { id: string; name: string; phone: string; focus: string; city?: string; notes?: string; archived: boolean };
type SDb = { id: string; name: string; phone: string; focus: string; city: string; notes: string; archived_at: string | null };
const mapS = (r: SDb): SupplierRow => ({ id: r.id, name: r.name, phone: displayPhone(r.phone) ?? r.phone, focus: r.focus, city: r.city || undefined, notes: r.notes || undefined, archived: !!r.archived_at });
export async function listSuppliers(ctx: Ctx, opts: { archived?: boolean } = {}): Promise<SupplierRow[]> {
  return (await ctx.db.query<SDb>(`SELECT * FROM supplier WHERE archived_at IS ${opts.archived ? "NOT " : ""}NULL ORDER BY name, id`)).map(mapS);
}
export async function getSupplier(ctx: Ctx, id: string): Promise<SupplierRow | null> {
  const r = await one<SDb>(ctx.db, `SELECT * FROM supplier WHERE id = ?`, [id]);
  return r ? mapS(r) : null;
}
export async function saveSupplier(ctx: Ctx, input: { id?: string; name: string; phone?: string; focus?: string; city?: string; notes?: string }): Promise<string> {
  const name = requireText(input.name, "name_required", "Supplier name is required");
  const at = toIso(ctx.now());
  const phone = input.phone?.trim() ? (normalisePhone(input.phone) ?? input.phone.trim()) : "";
  const id = input.id ?? ctx.newId();
  if (input.id && (await one(ctx.db, `SELECT 1 FROM supplier WHERE id = ?`, [id])))
    await ctx.db.exec(`UPDATE supplier SET name = ?, phone = ?, focus = ?, city = ?, notes = ?, updated_at = ? WHERE id = ?`, [name, phone, input.focus ?? "", input.city ?? "", input.notes ?? "", at, id]);
  else await ctx.db.exec(`INSERT INTO supplier (id, name, phone, focus, city, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, name, phone, input.focus ?? "", input.city ?? "", input.notes ?? "", at, at]);
  return id;
}
export async function archiveSupplier(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  await ctx.db.exec(`UPDATE supplier SET archived_at = ?, updated_at = ? WHERE id = ?`, [archived ? toIso(ctx.now()) : null, toIso(ctx.now()), id]);
}
