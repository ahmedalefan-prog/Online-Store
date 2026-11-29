"use client";
import { OrderForm } from "@/components/OrderForm";
import type { CartLine } from "@/components/CartLines";
import { Screen, WorkHeader } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Button, Empty } from "@/components/ui";
import { useQuery } from "@/lib/data/provider";
import { useSession } from "@/lib/session";

export function EditOrderScreen({ number }: { number: number }) {
  const { tr } = useSession();
  const q = useQuery(async (r) => {
    const order = await r.orders.getOrder(number);
    if (!order) return null;
    const customer = order.customerId ? await r.parties.getCustomer(order.customerId) : null;
    const lines: CartLine[] = [];
    for (const l of order.lines) {
      const v = await r.catalog.getVariant(l.variantId);
      lines.push({ variantId: l.variantId, productName: l.productName, size: l.size, color: l.color, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount, available: (v?.available ?? 0) + l.qty, avgCost: v?.avgCost ?? 0 });
    }
    return { order, customer, lines };
  }, [number]);
  return (
    <QueryView q={q} rows={3}>
      {(d) => d ? <OrderForm key={number} editing={d.order} initialLines={d.lines} customer={d.customer} /> : (
        <Screen header={<WorkHeader title={tr("ویرایش سفارش")} closeHref="/orders" />}><Empty text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>
      )}
    </QueryView>
  );
}
