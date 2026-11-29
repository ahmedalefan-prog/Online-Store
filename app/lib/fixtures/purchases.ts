import type { Purchase } from "../types";
import { vid } from "./products";

// Goods received from the three suppliers. Costs are the weighted-average inputs behind the product avgCost values.
export const PURCHASES: Purchase[] = [
  {
    id: "pu-004", supplierId: "s-003", date: "1405/09/04", method: "transfer", extra: 150_000, extraNote: "کرایهٔ باربری",
    lines: [
      { variantId: vid("p-011", "38", "نقره‌ای"), qty: 6, unitCost: 1_500_000 },
      { variantId: vid("p-011", "39", "نقره‌ای"), qty: 6, unitCost: 1_500_000 },
      { variantId: vid("p-010", "38", "سفید"), qty: 4, unitCost: 2_000_000 },
    ],
  },
  {
    id: "pu-003", supplierId: "s-001", date: "1405/09/02", method: "cash", extra: 0,
    lines: [
      { variantId: vid("p-001", "M", "مشکی"), qty: 10, unitCost: 1_650_000 },
      { variantId: vid("p-001", "L", "مشکی"), qty: 10, unitCost: 1_650_000 },
      { variantId: vid("p-003", "40", "آبی روشن"), qty: 8, unitCost: 1_200_000 },
    ],
  },
  {
    id: "pu-002", supplierId: "s-002", date: "1405/08/25", method: "card", extra: 90_000, extraNote: "پیک",
    lines: [
      { variantId: vid("p-007", "فری‌سایز", "قرمز"), qty: 12, unitCost: 430_000 },
      { variantId: vid("p-007", "فری‌سایز", "آبی"), qty: 12, unitCost: 430_000 },
      { variantId: vid("p-008", "فری‌سایز", "مشکی"), qty: 20, unitCost: 230_000 },
    ],
  },
  {
    id: "pu-001", supplierId: "s-001", date: "1405/08/10", method: "transfer", extra: 300_000, extraNote: "حمل و بیمه",
    lines: [
      { variantId: vid("p-002", "M", "زیتونی"), qty: 8, unitCost: 1_900_000 },
      { variantId: vid("p-002", "L", "زیتونی"), qty: 8, unitCost: 1_900_000 },
      { variantId: vid("p-005", "M", "سفید"), qty: 12, unitCost: 720_000 },
      { variantId: vid("p-005", "L", "شیری"), qty: 12, unitCost: 720_000 },
    ],
  },
];
