"use client";
import { OrderDetail } from "@/components/OrderDetail";
import { useNumberParam } from "@/lib/useParam";

export default function Page() {
  const n = useNumberParam("n");
  return <OrderDetail number={n ?? 0} />;
}
