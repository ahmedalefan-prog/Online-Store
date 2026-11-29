/** A14: expected cash = opening + cash received - cash refunds - cash expenses - cash paid to suppliers (+ cash back from supplier returns). */
export type CashFlows = { openingCash: number; cashIn: number; cashRefunds: number; cashExpenses: number; cashPaidToSuppliers: number; cashFromSupplierReturns?: number };
export function expectedCash(f: CashFlows): number {
  return f.openingCash + f.cashIn - f.cashRefunds - f.cashExpenses - f.cashPaidToSuppliers + (f.cashFromSupplierReturns ?? 0);
}
/** FR-45: next day's opening cash. */
export const nextOpeningCash = (counted: number, takenOut: number) => counted - takenOut;
export const cashDifference = (counted: number, expected: number) => counted - expected;
/** Net profit: gross profit + delivery fees charged - expenses (A3, matches the prototype's DAY figures). */
export const netProfit = (grossProfit: number, deliveryFees: number, expenses: number) => grossProfit + deliveryFees - expenses;
