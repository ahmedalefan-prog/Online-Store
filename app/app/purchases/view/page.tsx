"use client";
import { PurchaseDetailScreen } from "@/components/screens/PurchaseDetailScreen";
import { useParam } from "@/lib/useParam";

export default function Page() {
  const id = useParam("id");
  return <PurchaseDetailScreen id={id ?? ""} />;
}
