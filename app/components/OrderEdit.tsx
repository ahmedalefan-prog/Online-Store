"use client";
import { OrderForm } from "@/components/OrderForm";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Empty } from "@/components/ui";
import { useData } from "@/lib/data/store";
import { useSession } from "@/lib/session";

export function EditOrderScreen({ number }: { number: number }) {
  const { tr } = useSession();
  const { orders } = useData();
  const o = orders.find((x) => x.number === number);
  if (!o) return <Screen header={<WorkHeader title={tr("ویرایش سفارش")} closeHref="/orders" />}><Empty text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>;
  return <OrderForm key={number} editing={o} />;
}
