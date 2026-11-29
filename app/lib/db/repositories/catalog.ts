import { toIso } from "../../domain/dates";
import { DomainError, assertInt } from "../../domain/errors";
import { normaliseSearch } from "../../domain/normalise";
import { type Ctx, type Stamp, inTx, moveStock, one, requireText, scalar, stamp } from "./shared";

// ---------- categories and size systems ----------
export type CategoryRow = { id: string; name: string; system: "letters" | "numbers" | "free"; sizes: string[]; lowStockThreshold: number | null; archived: boolean };
type CatDb = { id: string; name: string; kind: "letters" | "numbers" | "free"; values_json: string; low_stock_threshold: number | null; archived_at: string | null };
const mapCat = (r: CatDb): CategoryRow => ({ id: r.id, name: r.name, system: r.kind, sizes: JSON.parse(r.values_json) as string[], lowStockThreshold: r.low_stock_threshold, archived: !!r.archived_at });

export async function listCategories(ctx: Ctx, opts: { includeArchived?: boolean } = {}): Promise<CategoryRow[]> {
  const rows = await ctx.db.query<CatDb>(
    `SELECT c.id, c.name, s.kind, s.values_json, c.low_stock_threshold, c.archived_at FROM category c JOIN size_system s ON s.id = c.size_system_id
     ${opts.includeArchived ? "" : "WHERE c.archived_at IS NULL"} ORDER BY c.created_at, c.rowid`,
  );
  return rows.map(mapCat);
}

/** Creates or updates a category; the size system is reused when one with the same kind and values exists. */
export async function saveCategory(ctx: Ctx, input: { id?: string; name: string; system: "letters" | "numbers" | "free"; sizes: string[]; lowStockThreshold?: number | null }): Promise<string> {
  const name = requireText(input.name, "name_required", "Category name is required");
  const sizes = input.sizes.map((s) => s.trim()).filter(Boolean);
  if (!sizes.length) throw new DomainError("sizes_required", "At least one size is required (use free size for none)");
  if (input.lowStockThreshold != null) assertInt(input.lowStockThreshold, "threshold", { min: 0 });
  return inTx(ctx, async (c) => {
    const at = toIso(c.now());
    const json = JSON.stringify(sizes);
    let sys = await one<{ id: string }>(c.db, `SELECT id FROM size_system WHERE kind = ? AND values_json = ?`, [input.system, json]);
    if (!sys) {
      sys = { id: c.newId() };
      await c.db.exec(`INSERT INTO size_system (id, name, kind, values_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [sys.id, sizes.join(" / "), input.system, json, at, at]);
    }
    const id = input.id ?? c.newId();
    const exists = input.id ? await one(c.db, `SELECT id FROM category WHERE id = ?`, [id]) : null;
    if (exists) await c.db.exec(`UPDATE category SET name = ?, size_system_id = ?, low_stock_threshold = ?, updated_at = ? WHERE id = ?`, [name, sys.id, input.lowStockThreshold ?? null, at, id]);
    else await c.db.exec(`INSERT INTO category (id, name, size_system_id, low_stock_threshold, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [id, name, sys.id, input.lowStockThreshold ?? null, at, at]);
    return id;
  });
}
export async function archiveCategory(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  await ctx.db.exec(`UPDATE category SET archived_at = ?, updated_at = ? WHERE id = ?`, [archived ? toIso(ctx.now()) : null, toIso(ctx.now()), id]);
}

// ---------- barcodes ----------
/** EAN-13 check digit for 12 digits. */
export function ean13(base12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(base12[i]) * (i % 2 ? 3 : 1);
  return base12 + String((10 - (sum % 10)) % 10);
}
/** Internal EAN-13 (prefix 20 = in-store use), unique among variants. */
export async function nextBarcode(c: Ctx): Promise<string> {
  for (;;) {
    const n = await scalar(c.db, `SELECT next_barcode_number AS v FROM settings WHERE id = 1`);
    await c.db.exec(`UPDATE settings SET next_barcode_number = next_barcode_number + 1 WHERE id = 1`);
    const code = ean13(`20${String(n).padStart(10, "0")}`);
    if (!(await one(c.db, `SELECT 1 FROM variant WHERE barcode = ?`, [code]))) return code;
  }
}

// ---------- products and variants ----------
export type VariantRow = {
  id: string; productId: string; size: string; color: string; barcode: string;
  onHand: number; reserved: number; available: number;
  /** effective low-stock threshold: variant ?? product ?? category ?? global (data-model) */
  threshold: number; priceOverride: number | null; unitPrice: number; avgCost: number; archived: boolean;
};
export type ProductRow = {
  id: string; name: string; categoryId: string; price: number; notes: string; archived: boolean;
  productThreshold: number | null; sizes: string[]; colors: string[]; avgCost: number; variants: VariantRow[];
};
type VDb = {
  id: string; product_id: string; size: string; colour: string; barcode: string; on_hand: number; reserved: number; price_override: number | null; avg_cost: number;
  v_thr: number | null; archived_at: string | null; sale_price: number; p_thr: number | null; c_thr: number | null; low_default: number;
};
const VSELECT = `SELECT v.id, v.product_id, v.size, v.colour, v.barcode, v.on_hand, v.reserved, v.price_override, v.avg_cost, v.low_stock_threshold AS v_thr, v.archived_at,
  p.sale_price, p.low_stock_threshold AS p_thr, c.low_stock_threshold AS c_thr, s.low_stock_default AS low_default
  FROM variant v JOIN product p ON p.id = v.product_id JOIN category c ON c.id = p.category_id JOIN settings s ON s.id = 1`;
const mapVariant = (r: VDb): VariantRow => ({
  id: r.id, productId: r.product_id, size: r.size, color: r.colour, barcode: r.barcode, onHand: r.on_hand, reserved: r.reserved, available: r.on_hand - r.reserved,
  threshold: r.v_thr ?? r.p_thr ?? r.c_thr ?? r.low_default, priceOverride: r.price_override, unitPrice: r.price_override ?? r.sale_price, avgCost: r.avg_cost, archived: !!r.archived_at,
});

export async function getVariant(ctx: Ctx, id: string): Promise<VariantRow | null> {
  const r = await one<VDb>(ctx.db, `${VSELECT} WHERE v.id = ?`, [id]);
  return r ? mapVariant(r) : null;
}
export async function findByBarcode(ctx: Ctx, code: string): Promise<{ product: { id: string; name: string; archived: boolean }; variant: VariantRow } | null> {
  const r = await one<VDb & { pname: string; parch: string | null }>(ctx.db, `SELECT x.*, p.name AS pname, p.archived_at AS parch FROM (${VSELECT} WHERE v.barcode = ?) x JOIN product p ON p.id = x.product_id`, [code.trim()]);
  return r ? { product: { id: r.product_id, name: r.pname, archived: !!r.parch }, variant: mapVariant(r) } : null;
}

type PDb = { id: string; name: string; category_id: string; sale_price: number; notes: string; archived_at: string | null; low_stock_threshold: number | null };
export async function getProduct(ctx: Ctx, id: string): Promise<ProductRow | null> {
  const p = await one<PDb>(ctx.db, `SELECT * FROM product WHERE id = ?`, [id]);
  if (!p) return null;
  const vs = (await ctx.db.query<VDb>(`${VSELECT} WHERE v.product_id = ? ORDER BY v.created_at, v.rowid`, [id])).map(mapVariant);
  return productFrom(p, vs);
}
function productFrom(p: PDb, vs: VariantRow[]): ProductRow {
  const uniq = (xs: string[]) => [...new Set(xs)];
  const stockUnits = vs.reduce((a, v) => a + Math.max(0, v.onHand), 0);
  // Product-level cost shown in lists: stock-weighted over variants, whole Toman (variants carry the real averages).
  const avgCost = stockUnits ? Math.round(vs.reduce((a, v) => a + Math.max(0, v.onHand) * v.avgCost, 0) / stockUnits) : Math.round(vs.reduce((a, v) => a + v.avgCost, 0) / Math.max(1, vs.length));
  return { id: p.id, name: p.name, categoryId: p.category_id, price: p.sale_price, notes: p.notes, archived: !!p.archived_at, productThreshold: p.low_stock_threshold, sizes: uniq(vs.map((v) => v.size)), colors: uniq(vs.map((v) => v.color)), avgCost, variants: vs };
}

export type ProductListItem = { id: string; name: string; categoryId: string; price: number; archived: boolean; totalStock: number; variantCount: number; lowCount: number; outCount: number };
/** Paged list (50) in stable name order; aggregate stock in SQL, never loads variants. Keyset = `after` (name, id). */
export async function listProducts(ctx: Ctx, opts: { q?: string; categoryId?: string; archived?: boolean; lowOnly?: boolean; after?: { name: string; id: string }; limit?: number } = {}): Promise<ProductListItem[]> {
  const where: string[] = [opts.archived ? "p.archived_at IS NOT NULL" : "p.archived_at IS NULL"];
  const params: unknown[] = [];
  if (opts.categoryId) { where.push("p.category_id = ?"); params.push(opts.categoryId); }
  if (opts.q?.trim()) {
    const q = `%${normaliseSearch(opts.q)}%`;
    where.push(`(p.search_text LIKE ? OR EXISTS (SELECT 1 FROM variant bv WHERE bv.product_id = p.id AND bv.barcode LIKE ?))`);
    params.push(q, q);
  }
  if (opts.after) { where.push("(p.name > ? OR (p.name = ? AND p.id > ?))"); params.push(opts.after.name, opts.after.name, opts.after.id); }
  const low = `(v.on_hand > 0 AND v.on_hand - v.reserved <= COALESCE(v.low_stock_threshold, p.low_stock_threshold, c.low_stock_threshold, s.low_stock_default))`;
  const having = opts.lowOnly ? `HAVING SUM(CASE WHEN ${low} THEN 1 ELSE 0 END) > 0` : "";
  const rows = await ctx.db.query<{ id: string; name: string; category_id: string; sale_price: number; archived_at: string | null; total: number; n: number; low: number; out: number }>(
    `SELECT p.id, p.name, p.category_id, p.sale_price, p.archived_at, COALESCE(SUM(v.on_hand), 0) AS total, COUNT(v.id) AS n,
            COALESCE(SUM(CASE WHEN ${low} THEN 1 ELSE 0 END), 0) AS low, COALESCE(SUM(CASE WHEN v.on_hand <= 0 THEN 1 ELSE 0 END), 0) AS out
     FROM product p JOIN category c ON c.id = p.category_id JOIN settings s ON s.id = 1 LEFT JOIN variant v ON v.product_id = p.id
     WHERE ${where.join(" AND ")} GROUP BY p.id ${having} ORDER BY p.name, p.id LIMIT ?`,
    [...params, opts.limit ?? 50],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, categoryId: r.category_id, price: r.sale_price, archived: !!r.archived_at, totalStock: r.total, variantCount: r.n, lowCount: r.low, outCount: r.out }));
}

export type VariantInput = { id?: string; size: string; color: string; barcode?: string; priceOverride?: number | null; threshold?: number | null; /** opening stock, only for a NEW variant */ onHand?: number; avgCost?: number };
export type ProductInput = { id?: string; name: string; categoryId: string; price: number; notes?: string; defaultThreshold?: number | null; variants: VariantInput[] };

/** Create or update a product with its variants in one transaction. Stock of existing variants changes only through movements (use adjustStock). */
export async function saveProduct(ctx: Ctx, input: ProductInput): Promise<string> {
  const name = requireText(input.name, "name_required", "Product name is required");
  assertInt(input.price, "price", { min: 0 });
  if (!input.variants.length) throw new DomainError("variants_required", "A product needs at least one size/colour");
  return inTx(ctx, async (c) => {
    const s = await stamp(c);
    if (!(await one(c.db, `SELECT 1 FROM category WHERE id = ?`, [input.categoryId]))) throw new DomainError("category_not_found", "Unknown category");
    const id = input.id ?? c.newId();
    const isNew = !(await one(c.db, `SELECT 1 FROM product WHERE id = ?`, [id]));
    const search = normaliseSearch(name);
    if (isNew) await c.db.exec(`INSERT INTO product (id, name, category_id, sale_price, low_stock_threshold, notes, search_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, name, input.categoryId, input.price, input.defaultThreshold ?? null, input.notes ?? "", search, s.at, s.at]);
    else await c.db.exec(`UPDATE product SET name = ?, category_id = ?, sale_price = ?, low_stock_threshold = ?, notes = ?, search_text = ?, updated_at = ? WHERE id = ?`, [name, input.categoryId, input.price, input.defaultThreshold ?? null, input.notes ?? "", search, s.at, id]);
    for (const v of input.variants) await upsertVariant(c, id, v, s);
    return id;
  });
}
async function upsertVariant(c: Ctx, productId: string, v: VariantInput, s: Stamp): Promise<void> {
  const size = requireText(v.size, "size_required", "Size is required");
  const colour = requireText(v.color, "colour_required", "Colour is required");
  if (v.priceOverride != null) assertInt(v.priceOverride, "priceOverride", { min: 0 });
  if (v.threshold != null) assertInt(v.threshold, "threshold", { min: 0 });
  const existing = v.id ? await one<{ id: string }>(c.db, `SELECT id FROM variant WHERE id = ?`, [v.id]) : await one<{ id: string }>(c.db, `SELECT id FROM variant WHERE product_id = ? AND size = ? AND colour = ?`, [productId, size, colour]);
  if (existing) {
    await c.db.exec(`UPDATE variant SET size = ?, colour = ?, price_override = ?, low_stock_threshold = ?, updated_at = ? WHERE id = ?`, [size, colour, v.priceOverride ?? null, v.threshold ?? null, s.at, existing.id]);
    if (v.barcode) await setBarcode(c, existing.id, v.barcode);
    return;
  }
  const id = v.id ?? c.newId();
  const barcode = v.barcode?.trim() || (await nextBarcode(c));
  if (!/^[0-9A-Za-z\-]{4,32}$/.test(barcode)) throw new DomainError("bad_barcode", "Barcode must be 4 to 32 letters/digits", { barcode });
  if (await one(c.db, `SELECT 1 FROM variant WHERE barcode = ?`, [barcode])) throw new DomainError("barcode_taken", "Another variant already uses this barcode", { barcode });
  if (v.avgCost != null) assertInt(v.avgCost, "avgCost", { min: 0 });
  await c.db.exec(`INSERT INTO variant (id, product_id, size, colour, price_override, barcode, avg_cost, low_stock_threshold, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, productId, size, colour, v.priceOverride ?? null, barcode, v.avgCost ?? 0, v.threshold ?? null, s.at, s.at]);
  if (v.onHand) {
    assertInt(v.onHand, "onHand", { min: 0 });
    await moveStock(c, { variantId: id, type: "adjust", onHand: v.onHand, refType: "adjustment", refId: null, reason: "initial", unitCost: v.avgCost ?? 0 }, s);
  }
}
async function setBarcode(c: Ctx, variantId: string, barcode: string): Promise<void> {
  const clash = await one<{ id: string }>(c.db, `SELECT id FROM variant WHERE barcode = ? AND id <> ?`, [barcode, variantId]);
  if (clash) throw new DomainError("barcode_taken", "Another variant already uses this barcode", { barcode });
  await c.db.exec(`UPDATE variant SET barcode = ? WHERE id = ?`, [barcode, variantId]);
}

export async function archiveProduct(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  const at = toIso(ctx.now());
  await ctx.db.exec(`UPDATE product SET archived_at = ?, updated_at = ? WHERE id = ?`, [archived ? at : null, at, id]);
}
export async function archiveVariant(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  const at = toIso(ctx.now());
  await ctx.db.exec(`UPDATE variant SET archived_at = ?, updated_at = ? WHERE id = ?`, [archived ? at : null, at, id]);
}

/** FR-55: all-or-nothing import. Rows that already exist (same product name and category) get new variants; the rest become products. */
export async function importProducts(ctx: Ctx, items: ProductInput[]): Promise<{ created: number; variants: number }> {
  return inTx(ctx, async (c) => {
    let created = 0;
    let variants = 0;
    for (const it of items) {
      const dup = await one<{ id: string }>(c.db, `SELECT id FROM product WHERE name = ? AND category_id = ?`, [it.name.trim(), it.categoryId]);
      if (!dup) created++;
      variants += it.variants.length;
      await saveProduct(c, dup ? { ...it, id: dup.id } : it);
    }
    return { created, variants };
  });
}

/** Where a product's photos live: rows only; files are in the PhotoStore (ADR-005). */
export async function addPhoto(ctx: Ctx, input: { id: string; productId: string; colour?: string | null; width?: number; height?: number; bytes?: number }): Promise<void> {
  await ctx.db.exec(`INSERT INTO product_photo (id, product_id, colour, width, height, bytes, absent, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`, [input.id, input.productId, input.colour ?? null, input.width ?? null, input.height ?? null, input.bytes ?? null, toIso(ctx.now())]);
}
/** Replaces the file behind an `absent` record: attaching a new photo clears the flag (FR-72). */
export async function clearPhotoAbsent(ctx: Ctx, photoId: string): Promise<void> {
  await ctx.db.exec(`UPDATE product_photo SET absent = 0 WHERE id = ?`, [photoId]);
}
export async function listPhotos(ctx: Ctx, productId: string): Promise<{ id: string; colour: string | null; absent: boolean }[]> {
  const rows = await ctx.db.query<{ id: string; colour: string | null; absent: number }>(`SELECT id, colour, absent FROM product_photo WHERE product_id = ? ORDER BY created_at, rowid`, [productId]);
  return rows.map((r) => ({ id: r.id, colour: r.colour, absent: !!r.absent }));
}
