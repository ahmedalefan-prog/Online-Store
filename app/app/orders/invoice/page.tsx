"use client";
import { InvoiceScreen } from "@/components/screens/InvoiceScreen";
import { useNumberParam } from "@/lib/useParam";

export default function Page() {
  const n = useNumberParam("n");
  return <InvoiceScreen number={n ?? 0} />;
}
