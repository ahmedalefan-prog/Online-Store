// Static export needs every dynamic URL at build time. Besides the fixture ids we pre-render a few spare
// order/product/customer slots for records created while clicking through (docs: Phase 5 switches to query params).
import { CUSTOMERS, SUPPLIERS } from "./fixtures/customers";
import { ORDERS } from "./fixtures/orders";
import { PRODUCTS } from "./fixtures/products";

const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
export const orderParams = () => [...ORDERS.map((o) => o.number), ...range(1053, 12), 9999].map((n) => ({ number: String(n) }));
export const productParams = () => [...PRODUCTS.map((p) => p.id), ...range(41, 10).map((n) => `p-0${n}`)].map((id) => ({ id }));
export const customerParams = () => [...CUSTOMERS.map((c) => c.id), ...range(11, 20).map((n) => `c-0${n}`)].map((id) => ({ id }));
export const supplierParams = () => [...SUPPLIERS.map((s) => s.id), ...range(4, 12).map((n) => `s-${String(n).padStart(3, "0")}`)].map((id) => ({ id }));
export const purchaseParams = () => range(1, 20).map((n) => ({ id: `pu-${String(n).padStart(3, "0")}` }));
