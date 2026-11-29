import type { SqlDriver } from "./driver";
import { migrate } from "./migrate";
import { createRepo } from "./repositories";
import type { Ctx } from "./repositories/shared";
import { seedDemo } from "./seed";
import { openSqlJs, type OpenOptions } from "./sqljsDriver";

/** Opens an in-memory sql.js database (web preview and tests), runs the migrations and optionally loads the demo fixtures. */
export async function openMemoryDatabase(opts: OpenOptions & { seed?: boolean; device?: boolean; ctx?: Partial<Omit<Ctx, "db">> } = {}) {
  const db = await openSqlJs(opts);
  await migrate(db);
  const repo = createRepo(db, opts.ctx);
  if (opts.seed) await seedDemo(repo.ctx, { device: opts.device });
  return { db, repo };
}
/** Same for any driver (the Android driver calls this once at start-up). */
export async function prepareDatabase(db: SqlDriver, ctx?: Partial<Omit<Ctx, "db">>) {
  await migrate(db);
  return createRepo(db, ctx);
}
