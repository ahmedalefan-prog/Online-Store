"use client";
// S15 Stock adjustment: set the counted quantity, or add / remove pieces, with a required reason.
import { useState } from "react";
import { useRun } from "@/lib/data/provider";
import type { ProductRow } from "@/lib/db/repositories/catalog";
import type { AdjustReason } from "@/lib/db/repositories/stock";
import { useSession } from "@/lib/session";
import { useErrorText } from "./errors";
import { Sheet } from "./Sheet";
import { Button, Chip, Field, KV, Notice, NumberField, Panel, Segmented, Stepper, TextField } from "./ui";

export const REASONS: AdjustReason[] = ["count", "damage", "gift", "lost"];
export function useReasonLabel() {
  const { tr } = useSession();
  return (r: string) => (r === "count" ? tr("شمارش") : r === "damage" ? tr("خرابی") : r === "gift" ? tr("هدیه") : r === "lost" ? tr("گم‌شدن") : r);
}

export function AdjustSheet({ open, onClose, product, variantId, onAdjusted }: { open: boolean; onClose: () => void; product: ProductRow; variantId?: string | null; onAdjusted?: (variantId: string, delta: number) => void }) {
  const { tr } = useSession();
  return (
    <Sheet open={open} onClose={onClose} title={tr("ثبت شمارش موجودی")}>
      {open ? <Body product={product} first={variantId ?? product.variants[0]?.id ?? ""} fixed={!!variantId} onClose={onClose} onAdjusted={onAdjusted} /> : null}
    </Sheet>
  );
}

function Body({ product, first, fixed, onClose, onAdjusted }: { product: ProductRow; first: string; fixed: boolean; onClose: () => void; onAdjusted?: (variantId: string, delta: number) => void }) {
  const { tr, fmt, toast } = useSession();
  const run = useRun();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const reasonLabel = useReasonLabel();
  const [vId, setVId] = useState(first);
  const [mode, setMode] = useState<"count" | "delta">("count");
  const [counted, setCounted] = useState<number | null>(null);
  const [sign, setSign] = useState<"add" | "remove">("add");
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState<AdjustReason | null>("count");
  const [note, setNote] = useState("");
  const live = product.variants.filter((x) => !x.archived);
  const v = live.find((x) => x.id === vId) ?? live[0];
  if (!v) return null;
  const delta = mode === "count" ? (counted === null ? 0 : counted - v.onHand) : sign === "add" ? qty : -qty;
  const after = v.onHand + delta;
  const problem = !reason ? tr("دلیل را انتخاب کنید") : mode === "count" && counted === null ? tr("تعداد شمارش‌شده را وارد کنید") : delta === 0 ? tr("تغییری برای ثبت وجود ندارد") : after < 0 ? tr("موجودی نمی‌تواند منفی شود") : "";
  // i18n:keep (product data)
  const label = `${product.name}، ${fmt.id(v.size)} ${v.color}`;
  const sgn = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt.id(Math.abs(n))}`;

  async function save() {
    if (problem || !reason) return;
    setBusy(true);
    setServerError("");
    const r = await run((x) => x.stock.adjustStock(v.id, delta, reason, note.trim() || undefined));
    setBusy(false);
    if (!r.ok) { setServerError(errorText(r.error)); return; }
    onAdjusted?.(v.id, delta);
    toast(tr("موجودی {label} شد {after} عدد", { label, after: fmt.id(after) }));
    onClose();
  }

  return (
    <div className="space-y-4 pt-2">
      {fixed ? (
        <Panel className="p-3"><p className="font-semibold">{product.name}</p><p className="text-sm text-muted">{fmt.id(v.size)}<span aria-hidden="true" className="mx-1.5 text-muted/60">|</span>{v.color}</p></Panel>
      ) : (
        <Field label={tr("کدام تنوع؟")}>
          {(p) => <select {...p} value={vId} onChange={(e) => { setVId(e.target.value); setCounted(null); }}>{live.map((x) => <option key={x.id} value={x.id}>{`${fmt.id(x.size)} ${x.color}`}</option>)}</select>}
        </Field>
      )}
      <Panel className="p-3">
        <KV k={tr("موجودی ثبت‌شده")} v={<bdi>{fmt.id(v.onHand)}</bdi>} />
        <KV k={tr("رزرو")} v={<bdi>{fmt.id(v.reserved)}</bdi>} />
        <KV k={tr("قابل فروش")} v={<bdi>{fmt.id(v.available)}</bdi>} strong />
      </Panel>
      <Segmented label={tr("روش ثبت")} value={mode} onChange={(m) => { setMode(m); setReason(m === "count" ? "count" : null); }} options={[{ value: "count", label: tr("شمارش قفسه") }, { value: "delta", label: tr("افزودن / کاستن") }]} />
      {mode === "count" ? (
        <NumberField label={tr("تعدادی که در قفسه شمردید")} value={counted} onChange={setCounted} />
      ) : (
        <div className="space-y-2">
          <Segmented label={tr("جهت تغییر")} value={sign} onChange={setSign} options={[{ value: "add", label: tr("افزودن") }, { value: "remove", label: tr("کاستن") }]} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">{tr("تعداد")}</span>
            <Stepper label={tr("تعداد تغییر")} value={qty} min={1} max={999} onChange={setQty} />
          </div>
        </div>
      )}
      <div role="radiogroup" aria-label={tr("دلیل (الزامی)")} className="space-y-1">
        <p className="text-sm font-semibold">{tr("دلیل (الزامی)")}</p>
        <div className="flex flex-wrap gap-2">{REASONS.map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{reasonLabel(r)}</Chip>)}</div>
      </div>
      <TextField label={tr("یادداشت (اختیاری)")} value={note} onChange={setNote} />
      {delta !== 0 && after >= 0 ? (
        <Notice icon={delta > 0 ? "plus" : "minus"}>{tr("موجودی از {from} به {to} می‌رسد", { from: fmt.id(v.onHand), to: fmt.id(after) })} <bdi dir="ltr" className="font-semibold">{sgn(delta)}</bdi></Notice>
      ) : null}
      <div className="sticky bottom-0 -mx-4 space-y-1 border-t border-line bg-[var(--glass-solid)] px-4 pt-3 pb-1">
        <Button full size="lg" loading={busy} disabled={!!problem} onClick={() => void save()}>{tr("ثبت تغییر موجودی {label}", { label })}</Button>
        {problem || serverError ? <p className={`text-center text-sm ${serverError ? "text-danger" : "text-muted"}`} role="status">{serverError || problem}</p> : null}
      </div>
    </div>
  );
}
