"use client";
import { CustomerScreen } from "@/components/screens/CustomerScreen";
import { useParam } from "@/lib/useParam";

export default function Page() {
  const id = useParam("id");
  return <CustomerScreen id={id ?? ""} />;
}
