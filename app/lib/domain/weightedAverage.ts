/**
 * Weighted average cost of ONE variant, whole Toman (data-model, FR-07):
 * `round((max(onHand,0) * avg + lineCost) / (max(onHand,0) + qty))`, `onHand` being the stock BEFORE the receipt.
 * `lineCost` is the full cost of the received line (qty x unit cost + its share of extra costs).
 */
export function weightedAverage(onHandBefore: number, avgCost: number, qty: number, lineCost: number): number {
  const base = Math.max(onHandBefore, 0);
  return Math.round((base * avgCost + lineCost) / (base + qty));
}
