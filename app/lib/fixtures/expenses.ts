import type { Expense } from "../types";

export const EXPENSE_CATEGORIES = ["اجاره", "حمل‌ونقل", "حقوق", "قبوض", "سایر"];

// Azar 1405 total: 12,850,000 (docs/screens.md 4.7)
export const EXPENSES: Expense[] = [
  { id: "e-4", date: "1405/09/08", category: "حمل‌ونقل", amount: 350_000, method: "cash", note: "پیک ارسال سفارش‌ها" },
  { id: "e-3", date: "1405/09/05", category: "قبوض", amount: 1_200_000, method: "transfer", note: "برق و اینترنت مغازه" },
  { id: "e-2", date: "1405/09/01", category: "اجاره", amount: 8_000_000, method: "transfer", note: "اجاره آذر" },
  { id: "e-1", date: "1405/09/01", category: "حقوق", amount: 3_300_000, method: "cash", note: "حقوق فروشنده نیمه‌وقت" },
];
