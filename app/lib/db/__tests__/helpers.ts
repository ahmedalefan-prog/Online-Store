import { migrate } from "../migrate";
import { createRepo, type Repo } from "../repositories";
import { seedDemo } from "../seed";
import { loadSqlJs, openSqlJs, type SqlJsDriver } from "../sqljsDriver";

export const T0 = "2026-11-29T08:00:00.000Z"; // 11:30 Tehran, 1405/09/08
export type TestEnv = { db: SqlJsDriver; repo: Repo; clock: { t: number; set(iso: string): void; advance(ms: number): void; tehran(date: string, hhmm?: string): void } };

export async function makeEnv(opts: { seed?: boolean; device?: boolean; now?: string; empty?: boolean } = {}): Promise<TestEnv> {
  await loadSqlJs();
  const db = await openSqlJs();
  if (!opts.empty) await migrate(db);
  let n = 0;
  const clock = {
    t: Date.parse(opts.now ?? T0),
    set(iso: string) { this.t = Date.parse(iso); },
    advance(ms: number) { this.t += ms; },
    tehran(date: string, hhmm = "12:00") {
      const [h, m] = hhmm.split(":").map(Number);
      this.t = Date.parse(`${date}T00:00:00.000Z`) + (h * 60 + m) * 60_000 - 3.5 * 3_600_000;
    },
  };
  const repo = createRepo(db, { now: () => new Date(clock.t), newId: () => `id-${String(++n).padStart(8, "0")}`, pinIterations: 1000 });
  if (opts.seed && !opts.empty) await seedDemo(repo.ctx, { device: opts.device });
  return { db, repo, clock };
}

/** A small catalog: one category, product "پیراهن" with 3 variants (stock 10, 10, 0) and price 1,000,000. */
export async function basics(env: TestEnv) {
  const { repo } = env;
  const cat = await repo.catalog.saveCategory({ name: "مانتو", system: "letters", sizes: ["S", "M", "L"] });
  const pid = await repo.catalog.saveProduct({
    name: "پیراهن", categoryId: cat, price: 1_000_000,
    variants: [{ size: "S", color: "مشکی", onHand: 10, avgCost: 600_000 }, { size: "M", color: "مشکی", onHand: 10, avgCost: 600_000 }, { size: "L", color: "مشکی", avgCost: 600_000 }],
  });
  const p = (await repo.catalog.getProduct(pid))!;
  const [S, M, L] = p.variants;
  const cust = await repo.parties.addCustomer("مریم حسینی", "09121234567");
  const sup = await repo.parties.saveSupplier({ name: "پوشاک آراز", phone: "09123456780" });
  return { cat, pid, S, M, L, cust, sup };
}

export const sumRows = async (env: TestEnv, sql: string, params?: unknown[]) => ((await env.db.query<{ v: number }>(sql, params))[0]?.v ?? 0);
