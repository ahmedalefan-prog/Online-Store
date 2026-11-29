"use client";
import { SupplierScreen } from "@/components/screens/SupplierScreen";
import { useParam } from "@/lib/useParam";

export default function Page() {
  const id = useParam("id");
  return <SupplierScreen id={id ?? ""} />;
}
