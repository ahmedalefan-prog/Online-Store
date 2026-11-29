"use client";
import { StockHistoryScreen } from "@/components/screens/StockHistoryScreen";
import { useParam } from "@/lib/useParam";

export default function Page() {
  const id = useParam("id");
  return <StockHistoryScreen id={id ?? ""} />;
}
