"use client";
import { ReturnScreen } from "@/components/screens/ReturnScreen";
import { useNumberParam } from "@/lib/useParam";

export default function Page() {
  const n = useNumberParam("n");
  return <ReturnScreen number={n ?? 0} />;
}
