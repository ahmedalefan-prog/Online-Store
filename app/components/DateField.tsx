"use client";
import { useId } from "react";
import { daysInMonth, MONTHS_FA, pad, parse } from "@/lib/jalali";
import { useSession } from "@/lib/session";

/** Solar Hijri date picker made of three native selects (accessible, 44 px, works offline). */
export function DateField({ label, value, onChange, minYear = 1404, maxYear = 1406 }: { label: string; value: string; onChange: (v: string) => void; minYear?: number; maxYear?: number }) {
  const { tr, fmt } = useSession();
  const id = useId();
  const [y, m, d] = parse(value);
  const set = (ny: number, nm: number, nd: number) => onChange(`${ny}/${pad(nm)}/${pad(Math.min(nd, daysInMonth(ny, nm)))}`);
  const cls = "min-h-11 rounded-lg border border-line bg-panel px-2 text-base";
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
        <select aria-label={tr("{label}: روز", { label })} id={`${id}-d`} className={cls} value={d} onChange={(e) => set(y, m, Number(e.target.value))}>
          {Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{fmt.digits(n)}</option>)}
        </select>
        <select aria-label={tr("{label}: ماه", { label })} className={cls} value={m} onChange={(e) => set(y, Number(e.target.value), d)}>
          {MONTHS_FA.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
        </select>
        <select aria-label={tr("{label}: سال", { label })} className={cls} value={y} onChange={(e) => set(Number(e.target.value), m, d)}>
          {years.map((n) => <option key={n} value={n}>{fmt.digits(n)}</option>)}
        </select>
      </div>
    </fieldset>
  );
}
