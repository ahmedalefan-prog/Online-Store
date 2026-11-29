import { addDaysIso, tehranDate, tehranParts } from "../../domain/dates";
import { DomainError, assertInt } from "../../domain/errors";
import { expectedCash, netProfit, nextOpeningCash } from "../../domain/closeDay";
import { type Ctx, type Method, inTx, lastClosedDate, one, scalar } from "./shared";
import { backupOverdue, getSettings } from "./settings";
import { lowStockCount } from "./stock";

const zeroByMethod = (): Record<Method, number> => ({ cash: 0, card: 0, transfer: 0 });

/** Every figure of the day/report screens for a range of Tehran business dates (inclusive). Voids and returns book on the day they happen. */
export type Figures = {
  from: string; to: string;
  grossSales: number; discounts: number; returns: number; netSales: number; deliveryFees: number;
  costOfGoods: number; grossProfit: number; expensesTotal: number; netProfit: number;
  paymentsIn: Record<Method, number>; refunds: Record<Method, number>; storeCreditUsed: number; storeCreditIssued: number;
  expensesByCategory: { category: string; amount: number }[];
  supplierPaid: Record<Method, number>; supplierRefunded: Record<Method, number>;
  salesCount: number;
  cash: { cashIn: number; cashRefunds: number; cashExpenses: number; cashPaidToSuppliers: number; cashFromSupplierReturns: number };
};

export async function figures(ctx: Pick<Ctx, "db">, from: string, to: string): Promise<Figures> {
  const db = ctx.db;
  const lines = (await one<{ gross: number; ld: number; cogs: number }>(db,
    `SELECT COALESCE(SUM(l.qty * l.unit_price), 0) AS gross, COALESCE(SUM(l.line_discount), 0) AS ld, COALESCE(SUM(l.qty * COALESCE(l.unit_cost, 0)), 0) AS cogs
     FROM order_line l JOIN orders o ON o.id = l.order_id WHERE l.sale_business_date BETWEEN ? AND ? AND o.status = 'delivered'`, [from, to]))!;
  const ord = (await one<{ inv: number; fee: number; n: number }>(db,
    `SELECT COALESCE(SUM(invoice_discount), 0) AS inv, COALESCE(SUM(delivery_fee), 0) AS fee, COUNT(*) AS n FROM orders WHERE status = 'delivered' AND delivered_business_date BETWEEN ? AND ?`, [from, to]))!;
  const ret = (await one<{ value: number }>(db, `SELECT COALESCE(SUM(return_value), 0) AS value FROM returns WHERE business_date BETWEEN ? AND ?`, [from, to]))!;
  // Cost of goods of returns is reversed on the return date ONLY for goods that went back on the shelf (FR-36).
  const retCost = await scalar(db, `SELECT COALESCE(SUM(rl.qty * COALESCE(l.unit_cost, 0)), 0) AS v FROM return_line rl JOIN returns r ON r.id = rl.return_id JOIN order_line l ON l.id = rl.order_line_id WHERE rl.restock = 1 AND r.business_date BETWEEN ? AND ?`, [from, to]);

  const paymentsIn = zeroByMethod();
  const refunds = zeroByMethod();
  let storeCreditUsed = 0;
  let storeCreditIssued = 0;
  const add = (method: string, direction: string, amount: number) => {
    if (method === "store_credit") {
      if (direction === "in") storeCreditUsed += amount;
      else storeCreditIssued += amount;
    } else if (direction === "in") paymentsIn[method as Method] += amount;
    else refunds[method as Method] += amount;
  };
  for (const r of await db.query<{ method: string; direction: string; v: number }>(`SELECT method, direction, SUM(amount) AS v FROM payment WHERE business_date BETWEEN ? AND ? GROUP BY method, direction`, [from, to])) add(r.method, r.direction, r.v);
  for (const r of await db.query<{ method: string; direction: string; v: number }>(`SELECT method, direction, SUM(amount) AS v FROM payment WHERE voided_business_date BETWEEN ? AND ? GROUP BY method, direction`, [from, to])) add(r.method, r.direction, -r.v);

  const exp = new Map<string, number>();
  const expCash = { cash: 0 };
  for (const r of await db.query<{ name: string; method: string; v: number }>(`SELECT c.name, e.method, SUM(e.amount) AS v FROM expense e JOIN expense_category c ON c.id = e.category_id WHERE e.business_date BETWEEN ? AND ? GROUP BY c.name, e.method`, [from, to])) {
    exp.set(r.name, (exp.get(r.name) ?? 0) + r.v);
    if (r.method === "cash") expCash.cash += r.v;
  }
  for (const r of await db.query<{ name: string; method: string; v: number }>(`SELECT c.name, e.method, SUM(e.amount) AS v FROM expense e JOIN expense_category c ON c.id = e.category_id WHERE e.voided_business_date BETWEEN ? AND ? GROUP BY c.name, e.method`, [from, to])) {
    exp.set(r.name, (exp.get(r.name) ?? 0) - r.v);
    if (r.method === "cash") expCash.cash -= r.v;
  }
  const supplierPaid = zeroByMethod();
  const supplierRefunded = zeroByMethod();
  for (const r of await db.query<{ kind: string; method: Method; v: number }>(`SELECT kind, payment_method AS method, SUM(total) AS v FROM purchase WHERE business_date BETWEEN ? AND ? GROUP BY kind, payment_method`, [from, to]))
    (r.kind === "purchase" ? supplierPaid : supplierRefunded)[r.method] += r.v;

  const discounts = lines.ld + ord.inv;
  const netSales = lines.gross - discounts - ret.value;
  const costOfGoods = lines.cogs - retCost;
  const grossProfit = netSales - costOfGoods;
  const expensesByCategory = [...exp.entries()].filter(([, v]) => v !== 0).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  const expensesTotal = expensesByCategory.reduce((a, e) => a + e.amount, 0);
  return {
    from, to, grossSales: lines.gross, discounts, returns: ret.value, netSales, deliveryFees: ord.fee, costOfGoods, grossProfit, expensesTotal,
    netProfit: netProfit(grossProfit, ord.fee, expensesTotal), paymentsIn, refunds, storeCreditUsed, storeCreditIssued, expensesByCategory, supplierPaid, supplierRefunded, salesCount: ord.n,
    cash: { cashIn: paymentsIn.cash, cashRefunds: refunds.cash, cashExpenses: expCash.cash, cashPaidToSuppliers: supplierPaid.cash, cashFromSupplierReturns: supplierRefunded.cash },
  };
}

// ---------- close the day (A14, FR-43..46) ----------
export type DayClose = { id: string; date: string; openingCash: number; expectedCash: number; countedCash: number; cashTakenOut: number; note: string; closedAt: string; totals: Figures };
type DcDb = { id: string; business_date: string; opening_cash: number; expected_cash: number; counted_cash: number; cash_taken_out: number; difference_note: string; totals_snapshot: string; closed_at: string };
const mapClose = (r: DcDb): DayClose => ({ id: r.id, date: r.business_date, openingCash: r.opening_cash, expectedCash: r.expected_cash, countedCash: r.counted_cash, cashTakenOut: r.cash_taken_out, note: r.difference_note, closedAt: r.closed_at, totals: JSON.parse(r.totals_snapshot) as Figures });

export async function listDayCloses(ctx: Ctx, limit = 31): Promise<DayClose[]> {
  return (await ctx.db.query<DcDb>(`SELECT * FROM day_close ORDER BY business_date DESC LIMIT ?`, [limit])).map(mapClose);
}
export async function getDayClose(ctx: Ctx, date: string): Promise<DayClose | null> {
  const r = await one<DcDb>(ctx.db, `SELECT * FROM day_close WHERE business_date = ?`, [date]);
  return r ? mapClose(r) : null;
}
export type DayPreview = { date: string; alreadyClosed: boolean; from: string; openingCash: number; expectedCash: number; figures: Figures };
/** The close-the-day screen before confirming: figures from the first uncovered day through `date` (default: today, Tehran). */
export async function previewClose(ctx: Ctx, date?: string, openingCash?: number): Promise<DayPreview> {
  const d = date ?? tehranDate(ctx.now());
  const last = await one<{ business_date: string; counted_cash: number; cash_taken_out: number }>(ctx.db, `SELECT business_date, counted_cash, cash_taken_out FROM day_close ORDER BY business_date DESC LIMIT 1`);
  const closed = !!(await one(ctx.db, `SELECT 1 FROM day_close WHERE business_date = ?`, [d]));
  const from = last && last.business_date < d ? addDaysIso(last.business_date, 1) : d;
  const f = await figures(ctx, from, d);
  const opening = last && last.business_date < d ? nextOpeningCash(last.counted_cash, last.cash_taken_out) : (openingCash ?? 0);
  return { date: d, alreadyClosed: closed, from, openingCash: opening, expectedCash: expectedCash({ openingCash: opening, ...f.cash }), figures: f };
}
/** FR-44: counted cash and cash taken out; a non-zero difference needs a note; the stored close is immutable (trigger) and its snapshot never changes. */
export async function closeDay(ctx: Ctx, input: { counted: number; takenOut?: number; note?: string; date?: string; openingCash?: number }): Promise<DayClose> {
  assertInt(input.counted, "counted", { min: 0 });
  const takenOut = input.takenOut ?? 0;
  assertInt(takenOut, "takenOut", { min: 0, max: input.counted });
  return inTx(ctx, async (c) => {
    const today = tehranDate(c.now());
    const date = input.date ?? today;
    if (date > today) throw new DomainError("future_day", "Cannot close a future day");
    const last = await lastClosedDate(c);
    if (last && date <= last) throw new DomainError("already_closed", "This day is already closed", { date, last });
    const p = await previewClose(c, date, input.openingCash);
    const diff = input.counted - p.expectedCash;
    if (diff !== 0 && !input.note?.trim()) throw new DomainError("difference_note_required", "A note is required when counted cash differs from expected", { difference: diff });
    const id = c.newId();
    await c.db.exec(`INSERT INTO day_close (id, business_date, opening_cash, expected_cash, counted_cash, cash_taken_out, difference_note, totals_snapshot, closed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, date, p.openingCash, p.expectedCash, input.counted, takenOut, input.note?.trim() ?? "", JSON.stringify(p.figures), c.now().toISOString()]);
    return mapClose((await one<DcDb>(c.db, `SELECT * FROM day_close WHERE id = ?`, [id]))!);
  });
}

// ---------- Home ----------
export type HomeSummary = {
  date: string; netSales: number; grossProfit: number; salesCount: number; newOrders: number; lowStock: number;
  dueToday: { count: number; total: number }; overdue: { count: number; total: number }; nextWeek: { count: number; total: number };
  lastBackupAt: string | null; lastBackupKind: "full" | "data_only" | null; lastFullBackupAt: string | null; backupOverdue: boolean; dayClosed: boolean;
};
export async function homeSummary(ctx: Ctx): Promise<HomeSummary> {
  const today = tehranDate(ctx.now());
  const f = await figures(ctx, today, today);
  const agg = async (cond: string, params: unknown[]) => {
    const r = (await one<{ n: number; v: number }>(ctx.db, `SELECT COUNT(*) AS n, COALESCE(SUM(i.amount - i.paid_amount), 0) AS v FROM installment i JOIN orders o ON o.id = i.order_id WHERE i.paid_amount < i.amount AND o.status = 'delivered' AND ${cond}`, params))!;
    return { count: r.n, total: r.v };
  };
  const s = await getSettings(ctx);
  return {
    date: today, netSales: f.netSales, grossProfit: f.grossProfit, salesCount: f.salesCount,
    newOrders: await scalar(ctx.db, `SELECT COUNT(*) AS v FROM orders WHERE status = 'new'`),
    lowStock: await lowStockCount(ctx),
    dueToday: await agg("i.due_date = ?", [today]), overdue: await agg("i.due_date < ?", [today]), nextWeek: await agg("i.due_date > ? AND i.due_date <= ?", [today, addDaysIso(today, 7)]),
    lastBackupAt: s.lastBackupAt, lastBackupKind: s.lastBackupKind, lastFullBackupAt: s.lastFullBackupAt, backupOverdue: await backupOverdue(ctx),
    dayClosed: !!(await one(ctx.db, `SELECT 1 FROM day_close WHERE business_date = ?`, [today])),
  };
}

// ---------- reports S27 ----------
export type ReportRange = "day" | "week" | "month";
export const RANGE_DAYS: Record<ReportRange, number> = { day: 1, week: 7, month: 30 };
export type TopRow = { productId: string; name: string; qty: number; revenue: number };
export type Report = {
  from: string; to: string; figures: Figures; topByQty: TopRow[]; topByRevenue: TopRow[]; bySource: { source: string; count: number }[];
  stock: { qty: number; valueAtCost: number }; debtOutstanding: number; openDays: number;
};
async function topProducts(db: Ctx["db"], from: string, to: string): Promise<TopRow[]> {
  const sold = await db.query<{ pid: string; name: string; qty: number; rev: number }>(
    `SELECT p.id AS pid, p.name, SUM(l.qty) AS qty, SUM(l.qty * l.unit_price - l.line_discount) AS rev
     FROM order_line l JOIN orders o ON o.id = l.order_id JOIN variant v ON v.id = l.variant_id JOIN product p ON p.id = v.product_id
     WHERE l.sale_business_date BETWEEN ? AND ? AND o.status = 'delivered' GROUP BY p.id`, [from, to]);
  const back = await db.query<{ pid: string; qty: number; rev: number }>(
    `SELECT p.id AS pid, SUM(rl.qty) AS qty, SUM(rl.refund_amount) AS rev FROM return_line rl JOIN returns r ON r.id = rl.return_id JOIN order_line l ON l.id = rl.order_line_id
     JOIN variant v ON v.id = l.variant_id JOIN product p ON p.id = v.product_id WHERE r.business_date BETWEEN ? AND ? GROUP BY p.id`, [from, to]);
  const m = new Map<string, TopRow>(sold.map((r) => [r.pid, { productId: r.pid, name: r.name, qty: r.qty, revenue: r.rev }]));
  for (const b of back) {
    const cur = m.get(b.pid);
    if (cur) { cur.qty -= b.qty; cur.revenue -= b.rev; }
  }
  return [...m.values()];
}
/** FR-47: a day, 7 days or 30 days ending today (Tehran). All aggregation is in SQL. */
export async function report(ctx: Ctx, range: ReportRange, n = 10): Promise<Report> {
  const to = tehranDate(ctx.now());
  const from = addDaysIso(to, -(RANGE_DAYS[range] - 1));
  const f = await figures(ctx, from, to);
  const tops = await topProducts(ctx.db, from, to);
  const stock = (await one<{ q: number; v: number }>(ctx.db, `SELECT COALESCE(SUM(v.on_hand), 0) AS q, COALESCE(SUM(MAX(v.on_hand, 0) * v.avg_cost), 0) AS v FROM variant v JOIN product p ON p.id = v.product_id WHERE p.archived_at IS NULL`))!;
  return {
    from, to, figures: f,
    topByQty: tops.slice().sort((a, b) => b.qty - a.qty).slice(0, n), topByRevenue: tops.slice().sort((a, b) => b.revenue - a.revenue).slice(0, n),
    bySource: await ctx.db.query<{ source: string; count: number }>(`SELECT source, COUNT(*) AS count FROM orders WHERE status = 'delivered' AND delivered_business_date BETWEEN ? AND ? GROUP BY source ORDER BY count DESC`, [from, to]),
    stock: { qty: stock.q, valueAtCost: stock.v },
    debtOutstanding: await scalar(ctx.db, `SELECT COALESCE(SUM(MAX(0, total - returned - paid)), 0) AS v FROM orders WHERE status = 'delivered'`),
    openDays: await scalar(ctx.db, `SELECT COUNT(DISTINCT d) AS v FROM (SELECT sale_business_date AS d FROM order_line WHERE sale_business_date BETWEEN ? AND ?)`, [from, to]),
  };
}

export type SeriesPoint = { label: string; v: number | null };
/** Home trend. `7`/`30`: net sales per Tehran day, `null` = nothing sold that day (a gap, never a zero). `today`: running total by hour. */
export async function salesSeries(ctx: Ctx, range: "today" | "7" | "30"): Promise<{ points: SeriesPoint[]; average: number; yesterday: number; today: number }> {
  const today = tehranDate(ctx.now());
  const yesterdayV = (await figures(ctx, addDaysIso(today, -1), addDaysIso(today, -1))).netSales;
  const todayV = (await figures(ctx, today, today)).netSales;
  if (range === "today") {
    const rows = [
      ...(await ctx.db.query<{ at: string; v: number }>(`SELECT l.sale_at AS at, l.qty * l.unit_price - l.line_discount AS v FROM order_line l JOIN orders o ON o.id = l.order_id WHERE l.sale_business_date = ? AND o.status = 'delivered'`, [today])),
      ...(await ctx.db.query<{ at: string; v: number }>(`SELECT delivered_at AS at, -invoice_discount AS v FROM orders WHERE status = 'delivered' AND delivered_business_date = ? AND invoice_discount > 0`, [today])),
      ...(await ctx.db.query<{ at: string; v: number }>(`SELECT at, -return_value AS v FROM returns WHERE business_date = ?`, [today])),
    ];
    const byHour = new Map<number, number>();
    for (const r of rows) byHour.set(tehranParts(r.at).hour, (byHour.get(tehranParts(r.at).hour) ?? 0) + r.v);
    const nowH = tehranParts(ctx.now()).hour;
    const first = Math.min(...[...byHour.keys(), nowH]);
    const last = Math.max(...[...byHour.keys(), nowH]);
    let cum = 0;
    const points: SeriesPoint[] = [];
    for (let h = first; h <= last; h++) {
      cum += byHour.get(h) ?? 0;
      points.push({ label: `${String(h).padStart(2, "0")}:00`, v: cum });
    }
    return { points, average: 0, yesterday: yesterdayV, today: todayV };
  }
  const days = range === "7" ? 7 : 30;
  const from = addDaysIso(today, -(days - 1));
  const gross = await ctx.db.query<{ d: string; v: number }>(`SELECT l.sale_business_date AS d, SUM(l.qty * l.unit_price - l.line_discount) AS v FROM order_line l JOIN orders o ON o.id = l.order_id WHERE l.sale_business_date BETWEEN ? AND ? AND o.status = 'delivered' GROUP BY d`, [from, today]);
  const inv = await ctx.db.query<{ d: string; v: number }>(`SELECT delivered_business_date AS d, SUM(invoice_discount) AS v FROM orders WHERE status = 'delivered' AND delivered_business_date BETWEEN ? AND ? GROUP BY d`, [from, today]);
  const ret = await ctx.db.query<{ d: string; v: number }>(`SELECT business_date AS d, SUM(return_value) AS v FROM returns WHERE business_date BETWEEN ? AND ? GROUP BY d`, [from, today]);
  const net = new Map<string, number>();
  for (const r of gross) net.set(r.d, (net.get(r.d) ?? 0) + r.v);
  for (const r of inv) net.set(r.d, (net.get(r.d) ?? 0) - r.v);
  for (const r of ret) net.set(r.d, (net.get(r.d) ?? 0) - r.v);
  const points: SeriesPoint[] = Array.from({ length: days }, (_, i) => {
    const d = addDaysIso(from, i);
    return { label: d, v: net.has(d) ? net.get(d)! : null };
  });
  const real = points.filter((p): p is { label: string; v: number } => p.v !== null);
  return { points, average: real.length ? Math.round(real.reduce((a, p) => a + p.v, 0) / real.length) : 0, yesterday: yesterdayV, today: todayV };
}
