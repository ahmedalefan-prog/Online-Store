"use client";
import { toLatinDigits } from "@/lib/format";
import { useSession } from "@/lib/session";
import { TextField } from "./ui";

const clean = (v: string) => toLatinDigits(v).replace(/\D/g, "").slice(0, 4);

/** New PIN entered twice. `ok` is true when both are 4 digits and equal. */
export function pinPairOk(a: string, b: string): boolean {
  return a.length === 4 && a === b;
}

export function NewPinFields({ value, onChange, labelA, labelB }: { value: { a: string; b: string }; onChange: (v: { a: string; b: string }) => void; labelA?: string; labelB?: string }) {
  const { tr } = useSession();
  labelA ??= tr("رمز جدید (۴ رقم)");
  labelB ??= tr("تکرار رمز");
  const mismatch = value.a.length === 4 && value.b.length === 4 && value.a !== value.b;
  return (
    <div className="space-y-3">
      <TextField label={labelA} value={value.a} onChange={(v) => onChange({ ...value, a: clean(v) })} dir="ltr" inputMode="numeric" hint={tr("فقط چهار رقم")} />
      <TextField label={labelB} value={value.b} onChange={(v) => onChange({ ...value, b: clean(v) })} dir="ltr" inputMode="numeric" error={mismatch ? tr("دو رمز یکسان نیستند") : ""} />
    </div>
  );
}
