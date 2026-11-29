// Stock movements per variant. The prototype derives them from orders, purchases and the owner's adjustments;
// Phase 5 reads the STOCK_MOVEMENT table instead (docs/data-model.md) and keeps this shape.
import type { Movement, Order, Product, Purchase } from "../types";

export function movementsFor(opts: { orders: Order[]; purchases: Purchase[]; adjustments: Movement[]; products: Product[]; productId: string }): Movement[] {
  const { orders, purchases, adjustments, products, productId } = opts;
  const mine = (variantId: string) => variantId.split(":")[0] === productId;
  const product = products.find((p) => p.id === productId);
  const out: Movement[] = [];
  for (const o of orders) {
    for (const [i, l] of o.lines.entries()) {
      if (!mine(l.variantId)) continue;
      const id = `${o.number}-${i}`;
      if (o.status === "new") {
        out.push({ id: `rs-${id}`, date: o.date, variantId: l.variantId, type: "reserve", qty: l.qty, refType: "order", refId: o.number });
      } else if (o.status === "cancelled") {
        out.push({ id: `rs-${id}`, date: o.date, variantId: l.variantId, type: "reserve", qty: l.qty, refType: "order", refId: o.number });
        out.push({ id: `rl-${id}`, date: o.date, variantId: l.variantId, type: "release", qty: -l.qty, refType: "order", refId: o.number });
      } else {
        out.push({ id: `sl-${id}`, date: o.deliveredAt ?? o.date, variantId: l.variantId, type: "sale", qty: -l.qty, refType: "order", refId: o.number, unitCost: product?.avgCost });
      }
    }
    for (const [k, r] of o.returns.entries()) {
      for (const rl of r.lines) {
        if (mine(rl.variantId) && rl.restock) out.push({ id: `rt-${o.number}-${k}-${rl.variantId}`, date: r.date, variantId: rl.variantId, type: "return_in", qty: rl.qty, refType: "order", refId: o.number });
      }
    }
  }
  for (const p of purchases) {
    for (const [i, l] of p.lines.entries()) {
      if (mine(l.variantId)) out.push({ id: `pu-${p.id}-${i}`, date: p.date, variantId: l.variantId, type: "purchase", qty: l.qty, refType: "purchase", refId: p.id, unitCost: l.unitCost });
    }
  }
  for (const a of adjustments) if (mine(a.variantId)) out.push(a);
  // Newest first; adjustments entered later in the same day come first because they were prepended.
  return out.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}
