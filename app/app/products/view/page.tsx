"use client";
import { ProductScreen } from "@/components/screens/ProductScreen";
import { useParam } from "@/lib/useParam";

export default function Page() {
  const id = useParam("id");
  return <ProductScreen id={id ?? ""} />;
}
