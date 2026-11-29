"use client";
import { useState } from "react";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";
import { DiscountEditor } from "./Pickers";
import { IconButton, Money, Notice, Stepper, Switch, Thumb, Sep } from "./ui";

/** One row of a cart / order form: the variant's names and stock are copied in when it is added, so the list needs no table snapshot. */
export type CartLine = { variantId: string; productName: string; size: string; color: string; qty: number; unitPrice: number; discount: number; available: number; avgCost: number };
export const lineTotal = (l: Pick<CartLine, "qty" | "unitPrice" | "discount">) => l.qty * l.unitPrice - l.discount;

export function CartLines({ lines, onChange, allowNegative, onAllowNegative, flash }: { lines: CartLine[]; onChange: (l: CartLine[]) => void; allowNegative: boolean; onAllowNegative: (v: boolean) => void; flash?: { id: string; n: number } | null }) {
  const { tr, fmt } = useSession();
  const [editing, setEditing] = useState<number | null>(null);
  const set = (i: number, patch: Partial<CartLine>) => onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <>
      <ul className="space-y-2">
        {lines.map((l, i) => {
          const av = l.available;
          const over = l.qty > av;
          return (
            <li key={`${l.variantId}-${flash?.id === l.variantId ? flash.n : 0}`} className={`card p-3 ${flash?.id === l.variantId ? "animate-flash" : ""}`}>
              <div className="flex items-start gap-3">
                <Thumb name={l.productName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{l.productName}</p>
                  <p className="text-sm text-muted"><bdi>{fmt.id(l.size)}</bdi><Sep />{l.color}<Sep /><Money v={l.unitPrice} /></p>
                </div>
                <IconButton icon="trash" label={tr("حذف {name}", { name: l.productName })} onClick={() => onChange(lines.filter((_, k) => k !== i))} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Stepper label={tr("تعداد {name}", { name: l.productName })} value={l.qty} min={1} onChange={(v) => set(i, { qty: v })} />
                <div className="text-end">
                  {l.discount > 0 ? <p className="text-xs text-muted">{tr("تخفیف:")} <Money v={l.discount} /></p> : null}
                  <p className="font-semibold"><Money v={lineTotal(l)} /></p>
                </div>
              </div>
              <button type="button" onClick={() => setEditing(i)} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-text"><Icon name="tag" size={16} />{l.discount > 0 ? tr("ویرایش تخفیف") : tr("تخفیف")}</button>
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
