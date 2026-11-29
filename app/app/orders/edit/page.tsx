"use client";
import { EditOrderScreen } from "@/components/OrderEdit";
import { useNumberParam } from "@/lib/useParam";

export default function Page() {
  const n = useNumberParam("n");
  return <EditOrderScreen number={n ?? 0} />;
}
