"use client";
import { InstallmentsScreen } from "@/components/screens/InstallmentsScreen";
import { useNumberParam } from "@/lib/useParam";

export default function Page() {
  const n = useNumberParam("n");
  return <InstallmentsScreen number={n ?? 0} />;
}
