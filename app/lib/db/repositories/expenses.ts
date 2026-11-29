import { addDaysIso, isValidIsoDate, tehranDate } from "../../domain/dates";
import { DomainError, assertInt } from "../../domain/errors";
import { type Ctx, type Method, inTx, lastClosedDate, one, requireMethod, requireText, stamp } from "./shared";

export type ExpenseRow = { id: string; date: string; category: string; amount: number; method: Method; note: string; void?: string };

export async function listExpenseCategories(ctx: Ctx): Promise<{ id: string; name: string }[]> {
  return ctx.db.query(`SELECT id, name FROM expense_category WHERE archived_at IS NULL ORDER BY sort_order, name`);
}
export async function saveExpenseCategory(ctx: Ctx, name: string): Promise<string> {
  const n = requireText(name, "name_required", "Category name is required");
  const ex = await one<{ id: string }>(ctx.db, `SELECT id FROM expense_category WHERE name = ?`, [n]);
  if (ex) {
    await ctx.db.exec(`UPDATE expense_category SET archived_at = NULL WHERE id = ?`, [ex.id]);
    return ex.id;
  }
  const id = ctx.newId();
  await ctx.db.exec(`INSERT INTO expense_category (id, name, sort_order) VALUES (?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM expense_category))`, [id, n]);
  return id;
}

/** FR-41: amount, category (by name; created when new), method, date (default today in Tehran), note. */
export async function addExpense(ctx: Ctx, e: { category: string; amount: number; method: Method; date?: string; note?: string }): Promise<string> {
  assertInt(e.amount, "amount", { min: 1 });
  requireMethod(e.method);
  return inTx(ctx, async (c) => {
    const s = await stamp(c);
    const date = e.date ?? tehranDate(c.now());
    if (!isValidIsoDate(date)) throw new DomainError("bad_date", "Date must be YYYY-MM-DD");
    const closed = await lastClosedDate(c);
    const bd = closed && date <= closed ? addDaysIso(closed, 1) : date; // a closed day is never touched (FR-46)
    const categoryId = await saveExpenseCategory(c, e.category);
    const id = c.newId();
    await c.db.exec(`INSERT INTO expense (id, category_id, amount, method, expense_date, business_date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, categoryId, e.amount, e.method, date, bd, e.note ?? "", s.at]);
    return id;
  });
}
/** Void with a reason; never deleted. The reversal books on the day it happens, so closed days stay as closed. */
export async function voidExpense(ctx: Ctx, id: string, reason: string): Promise<void> {
  const r = requireText(reason, "reason_required", "A reason is required to void");
  await inTx(ctx, async (c) => {
    const ex = await one<{ voided_at: string | null }>(c.db, `SELECT voided_at FROM expense WHERE id = ?`, [id]);
    if (!ex) throw new DomainError("expense_not_found", "Unknown expense");
    if (ex.voided_at) throw new DomainError("already_void", "Expense already voided");
    const s = await stamp(c);
    await c.db.exec(`UPDATE expense SET voided_at = ?, void_reason = ?, voided_business_date = ? WHERE id = ?`, [s.at, r, s.bd, id]);
  });
}
export async function listExpenses(ctx: Ctx, opts: { from?: string; to?: string; includeVoid?: boolean; limit?: number } = {}): Promise<ExpenseRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.from) { where.push("e.expense_date >= ?"); params.push(opts.from); }
  if (opts.to) { where.push("e.expense_date <= ?"); params.push(opts.to); }
  if (!opts.includeVoid) where.push("e.voided_at IS NULL");
  const rows = await ctx.db.query<{ id: string; expense_date: string; name: string; amount: number; method: Method; note: string; void_reason: string | null }>(
    `SELECT e.id, e.expense_date, c.name, e.amount, e.method, e.note, e.void_reason FROM expense e JOIN expense_category c ON c.id = e.category_id
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY e.expense_date DESC, e.created_at DESC, e.id DESC LIMIT ?`, [...params, opts.limit ?? 200]);
  return rows.map((r) => ({ id: r.id, date: r.expense_date, category: r.name, amount: r.amount, method: r.method, note: r.note, void: r.void_reason ?? undefined }));
}
