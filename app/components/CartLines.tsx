"use client";
import { useState } from "react";
import { available, findVariant } from "@/lib/data/products";
import { useData } from "@/lib/data/store";
import { useSession } from "@/lib/session";
import type { OrderLine } from "@/lib/types";
import { Icon } from "./Icon";
import { DiscountEditor } from "./Pickers";
import { IconButton, Money, Notice, Stepper, Switch, Thumb, Sep } from "./ui";

export const lineTotal = (l: OrderLine) => l.qty * l.unitPrice - l.discount;

export function CartLines({ lines, onChange, allowNegative, onAllowNegative, flash }: { lines: OrderLine[]; onChange: (l: OrderLine[]) => void; allowNegative: boolean; onAllowNegative: (v: boolean) => void; flash?: { id: string; n: number } | null }) {
  const { tr, fmt } = useSession();
  const { products } = useData();
  const [editing, setEditing] = useState<number | null>(null);
  const set = (i: number, patch: Partial<OrderLine>) => onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <>
      <ul className="space-y-2">
        {lines.map((l, i) => {
          const f = findVariant(products, l.variantId);
          if (!f) return null;
          const av = available(f.variant);
          const over = l.qty > av;
          return (
            <li key={`${l.variantId}-${flash?.id === l.variantId ? flash.n : 0}`} className={`rounded-xl border border-line bg-panel p-3 ${flash?.id === l.variantId ? "animate-flash" : ""}`}>
              <div className="flex items-start gap-3">
                <Thumb name={f.product.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{f.product.name}</p>
                  <p className="text-sm text-muted"><bdi>{fmt.id(f.variant.size)}</bdi><Sep />{f.variant.color}<Sep /><Money v={l.unitPrice} /></p>
                </div>
                <IconButton icon="trash" label={tr("حذف {name}", { name: f.product.name })} onClick={() => onChange(lines.filter((_, k) => k !== i))} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Stepper label={tr("تعداد {name}", { name: f.product.name })} value={l.qty} min={1} onChange={(v) => set(i, { qty: v })} />
                <div className="text-end">
                  {l.discount > 0 ? <p className="text-xs text-muted">{tr("تخفیف:")} <Money v={l.discount} /></p> : null}
                  <p className="font-bold"><Money v={lineTotal(l)} /></p>
                </div>
              </div>
              <button type="button" onClick={() => setEditing(i)} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent"><Icon name="tag" size={16} />{l.discount > 0 ? tr("ویرایش تخفیف") : tr("تخفیف")}</button>
              {over ? (
                <div className="mt-1 space-y-1">
                  <Notice tone="warn">{tr("فقط")} <bdi>{fmt.id(Math.max(av, 0))}</bdi>  {tr("عدد موجود است")}</Notice>
                  <Switch checked={allowNegative} onChange={onAllowNegative} label={tr("ادامه با موجودی منفی")} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {editing !== null && lines[editing] ? (
        <DiscountEditor open onClose={() => setEditing(null)} title={tr("تخفیف این کالا")} base={lines[editing].qty * lines[editing].unitPrice} current={lines[editing].discount} onApply={(a) => set(editing, { discount: a })} />
      ) : null}
    </>
  );
}
