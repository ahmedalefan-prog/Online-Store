export type Method = "cash" | "card" | "transfer";
export type Source = "whatsapp" | "telegram" | "instagram" | "walkin" | "other";
export type OrderStatus = "new" | "delivered" | "cancelled";
export type PayStatus = "unpaid" | "partial" | "paid";

export type Category = { id: string; name: string; system: "letters" | "numbers" | "free"; sizes: string[] };

export type Variant = {
  id: string; // `${productId}:${size}:${color}`
  productId: string;
  size: string;
  color: string;
  barcode: string;
  onHand: number;
  reserved: number;
  threshold: number;
  priceOverride?: number;
};

export type Product = {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  avgCost: number;
  colors: string[];
  sizes: string[];
  archived?: boolean;
  notes?: string;
  defaultThreshold: number;
  variants: Variant[];
};

export type Customer = {
  id: string;
  name: string;
  phone?: string;
  city?: string;
  address?: string;
  notes?: string;
  credit: number;
  reminders: string[]; // Solar dates a WhatsApp reminder was prepared
};

export type Supplier = { id: string; name: string; phone: string; focus: string; city?: string; notes?: string };


export type PurchaseLine = { variantId: string; qty: number; unitCost: number };

/** A saved purchase (goods received from a supplier). */
export type Purchase = {
  id: string;
  supplierId: string;
  date: string;
  lines: PurchaseLine[];
  extra: number;
  extraNote?: string;
  method: Method;
};

export type MovementType = "purchase" | "sale" | "reserve" | "release" | "return_in" | "adjust";
/** One stock movement of one variant. `qty` is signed: the change of on-hand stock, or of reserved stock for reserve/release. */
export type Movement = {
  id: string;
  date: string;
  variantId: string;
  type: MovementType;
  qty: number;
  refType: "order" | "purchase" | "adjustment";
  refId: string | number;
  unitCost?: number;
  reason?: string;
};
export type AdjustReason = "count" | "damage" | "gift" | "lost";

export type OrderLine = {
  variantId: string;
  qty: number;
  unitPrice: number;
  discount: number; // amount, whole line
  returnedQty?: number;
};

export type Payment = {
  id: string;
  date: string;
  method: Method;
  amount: number;
  ref?: string;
  note?: string;
  void?: { reason: string; date: string };
  refund?: boolean;
};

export type Installment = { n: number; of: number; due: string; amount: number; paid: number };

export type ReturnRecord = {
  date: string;
  kind: "return" | "exchange";
  lines: { variantId: string; qty: number; refund: number; restock: boolean }[];
  refundMethod: Method | "credit";
  amount: number;
};

export type Order = {
  number: number;
  date: string;
  customerId: string | null;
  source: Source;
  quick?: boolean;
  status: OrderStatus;
  lines: OrderLine[];
  invoiceDiscount: number;
  deliveryFee: number;
  notes?: string;
  cancelReason?: string;
  payments: Payment[];
  installments: Installment[];
  returns: ReturnRecord[];
  deliveredAt?: string;
};

export type Expense = { id: string; date: string; category: string; amount: number; method: Method; note: string; void?: string };

export type ClosedDay = { date: string; expected: number; counted: number; note?: string };
