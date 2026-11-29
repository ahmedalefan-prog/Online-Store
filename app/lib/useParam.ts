"use client";
import { useSearchParams } from "next/navigation";

/** Detail routes use query parameters (static export has no dynamic segments): /orders/view/?n=1042 */
export function useParam(name: string): string | null {
  return useSearchParams().get(name);
}
export function useNumberParam(name: string): number | null {
  const v = useSearchParams().get(name);
  const n = v === null ? NaN : Number(v);
  return Number.isInteger(n) ? n : null;
}
