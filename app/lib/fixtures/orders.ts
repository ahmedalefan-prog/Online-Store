import type { Installment, Method, Order, OrderLine, Payment, Source } from "../types";
import { vid } from "./products";
import { PRODUCTS } from "./products";

const price = (pid: string) => PRODUCTS.find((p) => p.id === pid)!.price;
const line = (pid: string, size: string, color: string, qty = 1, discount = 0, unit?: number): OrderLine => ({
  variantId: vid(pid, size, color),
  qty,
  unitPrice: unit ?? price(pid),
  discount,
});
const pay = (id: string, date: string, method: Method, amount: number, ref?: string): Payment => ({ id, date, method, amount, ref });
const inst = (n: number, of: number, due: string, amount: number, paid = 0): Installment => ({ n, of, due, amount, paid });

function make(o: Partial<Order> & Pick<Order, "number" | "date" | "customerId" | "source" | "status" | "lines">): Order {
  return { invoiceDiscount: 0, deliveryFee: 0, payments: [], installments: [], returns: [], ...o };
}

// The orders the screens depend on: docs/screens.md section 4.5
const CORE: Order[] = [
  make({ number: 1052, date: "1405/09/08", customerId: "c-006", source: "telegram", status: "new", lines: [line("p-003", "40", "آبی روشن")], notes: "رنگ را با عکس تأیید کرد." }),
  make({
    number: 1051, date: "1405/09/08", customerId: null, source: "walkin", quick: true, status: "delivered", deliveredAt: "1405/09/08",
    lines: [line("p-005", "M", "سفید", 1, 90_000)], payments: [pay("pay-1051", "1405/09/08", "card", 1_260_000)],
  }),
  make({
    number: 1050, date: "1405/09/08", customerId: null, source: "walkin", quick: true, status: "delivered", deliveredAt: "1405/09/08",
    lines: [line("p-009", "فری‌سایز", "قهوه‌ای", 1, 60_000)], payments: [pay("pay-1050", "1405/09/08", "cash", 1_890_000)],
  }),
  make({
    number: 1049, date: "1405/09/08", customerId: "c-003", source: "whatsapp", status: "delivered", deliveredAt: "1405/09/08",
    lines: [line("p-003", "40", "آبی روشن"), line("p-005", "L", "شیری")], invoiceDiscount: 300_000, deliveryFee: 120_000,
    payments: [pay("pay-1049", "1405/09/08", "transfer", 3_270_000, "5214")],
  }),
  make({
    number: 1048, date: "1405/09/07", customerId: "c-001", source: "whatsapp", status: "new",
    lines: [line("p-001", "L", "مشکی", 1, 650_000), line("p-007", "فری‌سایز", "قرمز"), line("p-005", "M", "سفید")],
    notes: "ارسال با پیک، فردا بعدازظهر.",
  }),
  make({
    number: 1047, date: "1405/09/07", customerId: "c-004", source: "telegram", status: "new",
    lines: [line("p-002", "M", "زیتونی")], payments: [pay("pay-1047", "1405/09/08", "cash", 600_000)],
  }),
  make({
    number: 1046, date: "1405/09/06", customerId: "c-007", source: "walkin", status: "delivered", deliveredAt: "1405/09/06",
    lines: [line("p-008", "فری‌سایز", "مشکی"), line("p-008", "فری‌سایز", "سرمه‌ای")], invoiceDiscount: 90_000,
    payments: [pay("pay-1046", "1405/09/06", "cash", 810_000)],
  }),
  make({
    number: 1044, date: "1405/09/03", customerId: "c-005", source: "whatsapp", status: "delivered", deliveredAt: "1405/09/03",
    lines: [line("p-003", "40", "آبی روشن"), { ...line("p-008", "فری‌سایز", "کرمی"), returnedQty: 1 }],
    payments: [
      pay("pay-1044", "1405/09/03", "card", 2_550_000),
      { id: "pay-1044r", date: "1405/09/08", method: "cash", amount: 450_000, refund: true, note: "مرجوعی روسری" },
    ],
    returns: [{ date: "1405/09/08", kind: "return", lines: [{ variantId: vid("p-008", "فری‌سایز", "کرمی"), qty: 1, refund: 450_000, restock: true }], refundMethod: "cash", amount: 450_000 }],
  }),
  make({
    number: 1043, date: "1405/09/02", customerId: "c-008", source: "whatsapp", status: "delivered", deliveredAt: "1405/09/02",
    lines: [line("p-011", "38", "نقره‌ای", 1, 250_000)], payments: [pay("pay-1043", "1405/09/02", "cash", 1_000_000)],
  }),
  make({
    number: 1042, date: "1405/09/01", customerId: "c-001", source: "whatsapp", status: "delivered", deliveredAt: "1405/09/01",
    lines: [line("p-001", "M", "کرمی"), line("p-007", "فری‌سایز", "آبی")],
    payments: [pay("pay-1042a", "1405/09/01", "cash", 1_000_000), pay("pay-1042b", "1405/09/01", "transfer", 1_450_000, "8841")],
    installments: [inst(1, 3, "1405/09/08", 400_000), inst(2, 3, "1405/10/08", 400_000), inst(3, 3, "1405/11/08", 400_000)],
  }),
  make({
    number: 1040, date: "1405/08/30", customerId: null, source: "instagram", status: "cancelled", cancelReason: "مشتری منصرف شد",
    lines: [line("p-005", "M", "سفید")],
  }),
];

// Older orders tied to installments (section 4.6). Totals are derived from lines; the payments make the balance.
const INSTALLMENT_ORDERS: Order[] = [
  make({
    number: 1039, date: "1405/07/12", customerId: "c-003", source: "whatsapp", status: "delivered", deliveredAt: "1405/07/12",
    lines: [line("p-009", "فری‌سایز", "مشکی"), line("p-008", "فری‌سایز", "مشکی", 2, 100_000)],
    // 1,950,000 + 900,000 - 100,000 = 2,750,000 ... adjusted below via invoice discount
    invoiceDiscount: 1_000_000,
    payments: [pay("pay-1039a", "1405/07/12", "cash", 700_000), pay("pay-1039b", "1405/08/12", "card", 350_000), pay("pay-1039c", "1405/07/20", "cash", 350_000)],
    installments: [inst(1, 3, "1405/07/12", 350_000, 350_000), inst(2, 3, "1405/08/12", 350_000, 350_000), inst(3, 3, "1405/09/12", 350_000)],
  }),
  make({
    number: 1038, date: "1405/07/24", customerId: "c-002", source: "telegram", status: "delivered", deliveredAt: "1405/07/24",
    lines: [line("p-014", "M", "مشکی"), line("p-004", "40", "طوسی")], // 5,200,000 + 1,750,000
    invoiceDiscount: 3_950_000,
    payments: [pay("pay-1038a", "1405/07/24", "cash", 1_000_000), pay("pay-1038b", "1405/07/24", "transfer", 500_000, "3377")],
    installments: [inst(1, 4, "1405/07/24", 500_000, 500_000), inst(2, 4, "1405/08/24", 500_000), inst(3, 4, "1405/09/24", 500_000), inst(4, 4, "1405/10/24", 500_000)],
  }),
  make({
    number: 1036, date: "1405/08/20", customerId: "c-006", source: "whatsapp", status: "delivered", deliveredAt: "1405/08/20",
    lines: [line("p-006", "M", "زمردی"), line("p-007", "فری‌سایز", "سبز")], // 4,900,000 + 800,000
    invoiceDiscount: 3_100_000,
    payments: [pay("pay-1036", "1405/08/20", "cash", 1_600_000)],
    installments: [inst(1, 2, "1405/09/02", 500_000), inst(2, 2, "1405/10/02", 500_000)],
  }),
];

const SOURCES: Source[] = ["whatsapp", "telegram", "walkin", "instagram", "whatsapp"];
const METHODS: Method[] = ["cash", "card", "transfer", "card", "cash"];
const CUST = ["c-004", "c-005", "c-007", "c-003", "c-004", "c-002", "c-005", "c-004", "c-007", "c-006", "c-004"];
const DATES = ["1405/08/12", "1405/08/13", "1405/08/15", "1405/08/16", "1405/08/18", "1405/08/19", "1405/08/22", "1405/08/24", "1405/08/26", "1405/08/27", "1405/08/29"];
const PICKS: Array<[string, string, string]> = [
  ["p-001", "S", "مشکی"], ["p-004", "38", "مشکی"], ["p-005", "L", "سفید"], ["p-010", "38", "سفید"], ["p-012", "فری‌سایز", "طلایی"],
  ["p-013", "فری‌سایز", "طوسی"], ["p-015", "M", "آبی"], ["p-016", "38", "کرمی"], ["p-018", "فری‌سایز", "صورتی"], ["p-020", "S", "سرمه‌ای"], ["p-025", "فری‌سایز", "مشکی"],
];

// 1027–1035, 1037, 1041 (11 orders): delivered and fully paid
const OLDER_NUMBERS = [1041, 1037, 1035, 1034, 1033, 1032, 1031, 1030, 1029, 1028, 1027];
const OLDER: Order[] = OLDER_NUMBERS.map((number, i) => {
  const [pid, size, color] = PICKS[i];
  const l = line(pid, size, color, 1, i % 3 === 0 ? 50_000 : 0);
  const total = l.unitPrice - l.discount;
  const date = DATES[DATES.length - 1 - i];
  return make({
    number, date, customerId: i % 4 === 3 ? null : CUST[i], source: SOURCES[i % SOURCES.length], status: "delivered", deliveredAt: date,
    lines: [l], payments: [pay(`pay-${number}`, date, METHODS[i % METHODS.length], total)],
  });
});

export const ORDERS: Order[] = [...CORE, ...INSTALLMENT_ORDERS, ...OLDER].sort((a, b) => b.number - a.number);
export const NEXT_ORDER_NUMBER = 1053;
