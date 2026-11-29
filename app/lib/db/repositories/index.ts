import type { SqlDriver } from "../driver";
import * as catalog from "./catalog";
import * as deviceLocal from "./deviceLocal";
import * as expenses from "./expenses";
import * as orders from "./orders";
import * as parties from "./parties";
import * as purchases from "./purchases";
import * as reports from "./reports";
import * as returns from "./returns";
import * as search from "./search";
import * as settings from "./settings";
import { type Ctx, createCtx } from "./shared";
import * as stock from "./stock";

export * from "./shared";
export { catalog, deviceLocal, expenses, orders, parties, purchases, reports, returns, search, settings, stock };

type Rest<F> = F extends (ctx: Ctx, ...a: infer A) => infer R ? (...a: A) => R : never;
type Bound<M> = { [K in keyof M as M[K] extends (ctx: Ctx, ...a: never[]) => unknown ? K : never]: Rest<M[K]> };
function bind<M extends object>(mod: M, ctx: Ctx): Bound<M> {
  const out: Record<string, unknown> = {};
  for (const [k, fn] of Object.entries(mod)) if (typeof fn === "function") out[k] = (...a: unknown[]) => (fn as (c: Ctx, ...r: unknown[]) => unknown)(ctx, ...a);
  return out as Bound<M>;
}

/** All repositories bound to one database: `repo.orders.createOrder(input)`, `repo.reports.homeSummary()`, ... Same names as the prototype's actions where they exist. */
export function createRepo(db: SqlDriver, opts: Partial<Omit<Ctx, "db">> = {}) {
  const ctx = createCtx(db, opts);
  return {
    ctx,
    catalog: bind(catalog, ctx), deviceLocal: bind(deviceLocal, ctx), expenses: bind(expenses, ctx), orders: bind(orders, ctx), parties: bind(parties, ctx),
    purchases: bind(purchases, ctx), reports: bind(reports, ctx), returns: bind(returns, ctx), search: bind(search, ctx), settings: bind(settings, ctx), stock: bind(stock, ctx),
  };
}
export type Repo = ReturnType<typeof createRepo>;
