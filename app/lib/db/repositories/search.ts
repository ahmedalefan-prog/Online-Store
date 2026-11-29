import { normaliseSearch, phoneKey } from "../../domain/normalise";
import type { Ctx } from "./shared";

export type SearchResults = {
  products: { id: string; name: string; matchedBarcode?: string; variantId?: string }[];
  customers: { id: string; name: string; phone?: string }[];
  orders: { number: number; status: string; customerName: string | null }[];
};
/**
 * S03 (FR-60): product name or barcode, customer name or phone (any part, any digit system), order number.
 * Order numbers match as an exact number or a prefix through index range scans (no full scan).
 */
export async function searchAll(ctx: Ctx, q: string, limit = 20): Promise<SearchResults> {
  const text = normaliseSearch(q);
  if (!text) return { products: [], customers: [], orders: [] };
  const like = `%${text}%`;
  const key = phoneKey(q);
  const products = await ctx.db.query<{ id: string; name: string; barcode: string | null; vid: string | null }>(
    `SELECT p.id, p.name, NULL AS barcode, NULL AS vid FROM product p WHERE p.archived_at IS NULL AND p.search_text LIKE ?
     UNION ALL SELECT p.id, p.name, v.barcode, v.id FROM variant v JOIN product p ON p.id = v.product_id WHERE p.archived_at IS NULL AND v.barcode LIKE ?
     LIMIT ?`, [like, like, limit]);
  const customers = await ctx.db.query<{ id: string; name: string; phone: string | null }>(
    `SELECT id, name, phone FROM customer WHERE archived_at IS NULL AND (search_text LIKE ? ${key.length >= 3 ? "OR phone_key LIKE ?" : ""}) ORDER BY name LIMIT ?`,
    key.length >= 3 ? [like, `%${key}%`, limit] : [like, limit]);
  let orders: { number: number; status: string; cname: string | null }[] = [];
  if (/^\d{1,9}$/.test(text)) {
    const n = Number(text);
    const ranges: string[] = ["o.number = ?"];
    const params: unknown[] = [n];
    for (let k = 1; k <= 3 && String(n).length + k <= 9; k++) { ranges.push("(o.number BETWEEN ? AND ?)"); params.push(n * 10 ** k, n * 10 ** k + 10 ** k - 1); }
    orders = await ctx.db.query(`SELECT o.number, o.status, c.name AS cname FROM orders o LEFT JOIN customer c ON c.id = o.customer_id WHERE ${ranges.join(" OR ")} ORDER BY o.number DESC LIMIT ?`, [...params, limit]);
  }
  const seen = new Set<string>();
  return {
    products: products.filter((p) => (seen.has(p.id + (p.vid ?? "")) ? false : (seen.add(p.id + (p.vid ?? "")), true))).map((p) => ({ id: p.id, name: p.name, matchedBarcode: p.barcode ?? undefined, variantId: p.vid ?? undefined })),
    customers: customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone ?? undefined })),
    orders: orders.map((o) => ({ number: o.number, status: o.status, customerName: o.cname })),
  };
}
