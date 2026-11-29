"use client";
import { OrderForm } from "@/components/OrderForm";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Empty } from "@/components/ui";
import { useData } from "@/lib/data/store";

export function EditOrderScreen({ number }: { number: number }) {
  const { orders } = useData();
  const o = orders.find((x) => x.number === number);
  if (!o) return <Screen header={<WorkHeader title="ویرایش سفارش" closeHref="/orders" />}><Empty text="این سفارش پیدا نشد" action={<Button href="/orders">بازگشت به سفارش‌ها</Button>} /></Screen>;
  return <OrderForm key={number} editing={o} />;
}
