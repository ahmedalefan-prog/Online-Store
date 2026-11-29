"use client";
import { useMemo, useState } from "react";
import { available, findVariant, isLow, unitPriceOf } from "@/lib/data/products";
import { useActions, useData } from "@/lib/data/store";
import { toLatinDigits } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Customer, Product, Variant } from "@/lib/types";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Button, Digits, Money, NumberField, Notice, Segmented, TextField, Thumb, Sep } from "./ui";

function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="relative">
      <label className="sr-only" htmlFor={`sb-${label}`}>{label}</label>
      <Icon name="search" size={20} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" />
      <input id={`sb-${label}`} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="block min-h-11 w-full rounded-lg border border-line bg-panel ps-10 pe-3 text-base placeholder:text-muted" />
    </div>
  );
}

/** Product, then a size (rows) x colour (columns) grid showing available quantity. Cells at 0 stay selectable (oversell path). */
export function VariantPicker({ open, onClose, onPick, hideStock, title }: { open: boolean; onClose: () => void; onPick: (p: Product, v: Variant) => void; hideStock?: boolean; title?: string }) {
  const { tr, fmt } = useSession();
  title ??= tr("انتخاب کالا");
  const { products } = useData();
  const [text, setText] = useState("");
  const [pid, setPid] = useState<string | null>(null);
  const product = products.find((p) => p.id === pid);
  const list = useMemo(() => {
    const n = toLatinDigits(text).trim();
    return products.filter((p) => !p.archived && (!n || p.name.includes(n) || p.variants.some((v) => v.barcode.includes(n)))).slice(0, 12);
  }, [products, text]);
  const close = () => { setPid(null); setText(""); onClose(); };
  return (
    <Sheet open={open} onClose={close} title={product ? product.name : title}>
      {product ? (
        <div className="space-y-3 pt-2">
          <button type="button" onClick={() => setPid(null)} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-text"><Icon name="back" size={18} />{tr("همهٔ محصولات")}</button>
          <p className="text-sm text-muted">{tr("قیمت:")} <Money v={product.price} /></p>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-center text-sm">
              <thead>
                <tr><th scope="col"><span className="sr-only">{tr("سایز / رنگ")}</span></th>{product.colors.map((c) => <th key={c} scope="col" className="px-1 text-xs font-semibold text-muted">{c}</th>)}</tr>
              </thead>
              <tbody>
                {product.sizes.map((s) => (
                  <tr key={s}>
                    <th scope="row" className="pe-1 text-xs font-semibold text-muted"><bdi>{fmt.id(s)}</bdi></th>
                    {product.colors.map((c) => {
                      const v = product.variants.find((x) => x.size === s && x.color === c)!;
                      const av = available(v);
                      return (
                        <td key={c}>
                          <button type="button" onClick={() => { onPick(product, v); close(); }} aria-label={`${s} ${c}${hideStock ? "" : tr("، موجود {av}", { av })}`}
                            className={`flex min-h-11 w-full min-w-14 flex-col items-center justify-center rounded-lg border px-1 ${av <= 0 ? "border-dashed border-muted bg-surface text-muted" : isLow(v) ? "border-warn bg-warn-soft text-warn" : "border-line bg-panel"} hover:bg-soft active:bg-line`}>
                            {hideStock ? <Icon name="plus" size={16} /> : <span className="font-semibold"><bdi>{fmt.id(Math.max(av, 0))}</bdi></span>}
                            {!hideStock && av <= 0 ? <span className="text-[10px] leading-none">{tr("ناموجود")}</span> : null}
                            {!hideStock && av > 0 && isLow(v) ? <span className="text-[10px] leading-none">{tr("کم")}</span> : null}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          <SearchBox value={text} onChange={setText} placeholder={tr("نام محصول یا بارکد")} label="variant" />
          <ul className="divide-y divide-line">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setPid(p.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-start hover:bg-soft">
                  <Thumb name={p.name} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="text-sm text-muted"><Money v={p.price} /></span></span>
                  <Icon name="chevron" size={18} className="text-muted" />
                </button>
              </li>
            ))}
            {list.length === 0 ? <li className="py-6 text-center text-muted">{tr("محصولی پیدا نشد")}</li> : null}
          </ul>
        </div>
      )}
    </Sheet>
  );
}

export function CustomerPicker({ open, onClose, onPick, initialNew }: { open: boolean; onClose: () => void; onPick: (c: Customer) => void; initialNew?: { name: string; phone: string } }) {
  const { tr } = useSession();
  const { customers } = useData();
  const actions = useActions();
  const [text, setText] = useState("");
  const [creating, setCreating] = useState(!!initialNew);
  const [name, setName] = useState(initialNew?.name ?? "");
  const [phone, setPhone] = useState(initialNew?.phone ?? "");
  const [err, setErr] = useState("");
  const phoneNorm = toLatinDigits(phone).replace(/\D/g, "");
  const dup = phoneNorm.length >= 10 ? customers.find((c) => c.phone === phoneNorm) : undefined;
  const list = useMemo(() => {
    const n = toLatinDigits(text).trim();
    return customers.filter((c) => !n || c.name.includes(n) || (c.phone ?? "").includes(n));
  }, [customers, text]);
  const close = () => { setCreating(false); onClose(); };
  return (
    <Sheet open={open} onClose={close} title={creating ? tr("مشتری جدید") : tr("انتخاب مشتری")}>
      {creating ? (
        <div className="space-y-3 pt-2">
          <TextField label={tr("نام مشتری")} value={name} onChange={(v) => { setName(v); setErr(""); }} error={err} />
          <TextField label={tr("شمارهٔ تلفن")} value={phone} onChange={setPhone} dir="ltr" hint={tr("مثال: ۰۹۱۲۱۲۳۴۵۶۷")} />
          {dup ? (
            <Notice tone="warn" action={<Button size="sm" onClick={() => { onPick(dup); close(); }}>{tr("استفاده از")} {dup.name}</Button>}>
              
              {tr("این شماره قبلاً ثبت شده:")} {dup.name}{tr(". استفاده شود؟")}
            </Notice>
          ) : null}
          <div className="flex gap-2 pt-1">
            <Button full disabled={!!dup} onClick={() => {
              if (!name.trim()) { setErr(tr("نام مشتری را وارد کنید")); return; }
              const c = actions.addCustomer(name.trim(), phoneNorm || undefined);
              onPick(c); close();
            }}>{tr("ذخیرهٔ مشتری")}</Button>
            <Button variant="secondary" onClick={() => setCreating(false)}>{tr("بازگشت")}</Button>
          </div>
          {dup ? <p className="text-sm text-muted">{tr("برای ثبت مشتری جدید، شمارهٔ دیگری وارد کنید.")}</p> : null}
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          <SearchBox value={text} onChange={setText} placeholder={tr("نام یا شمارهٔ تلفن")} label="customer" />
          <button type="button" onClick={() => setCreating(true)} className="flex min-h-12 w-full items-center gap-2 rounded-lg px-1 font-semibold text-blue-text hover:bg-soft"><Icon name="plus" size={20} />{tr("مشتری جدید")}</button>
          {!text ? <p className="text-xs font-semibold text-muted">{tr("مشتریان اخیر")}</p> : null}
          <ul className="divide-y divide-line">
            {list.slice(0, 10).map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => { onPick(c); close(); }} className="flex min-h-14 w-full items-center gap-3 py-2 text-start hover:bg-soft">
                  <span className="flex size-10 items-center justify-center rounded-full bg-soft text-muted"><Icon name="user" size={20} /></span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span><span className="text-sm text-muted">{c.phone ? <Digits v={c.phone} /> : tr("بدون شماره")}<Sep />{c.city}</span></span>
                </button>
              </li>
            ))}
            {list.length === 0 ? <li className="py-6 text-center text-muted">{tr("مشتری پیدا نشد؛ «مشتری جدید» را بزنید")}</li> : null}
          </ul>
        </div>
      )}
    </Sheet>
  );
}

/** Amount or percent of a base amount. Applies as a whole-Toman amount. */
export function DiscountEditor({ open, onClose, base, current, onApply, title }: { open: boolean; onClose: () => void; base: number; current: number; onApply: (amount: number) => void; title: string }) {
  const { tr, fmt } = useSession();
  const [mode, setMode] = useState<"amount" | "percent">("amount");
  const [v, setV] = useState<number | null>(current || null);
  const amount = mode === "percent" ? Math.round(((v ?? 0) / 100) * base) : v ?? 0;
  const err = amount > base ? tr("تخفیف از مبلغ بیشتر است") : mode === "percent" && (v ?? 0) > 100 ? tr("درصد نمی‌تواند بیشتر از ۱۰۰ باشد") : "";
  return (
    <Sheet open={open} onClose={onClose} title={title} footer={
      <div className="flex gap-2">
        <Button full disabled={!!err} onClick={() => { onApply(amount); onClose(); }}>{tr("اعمال تخفیف {amount}", { amount: fmt.money(amount) })}</Button>
        {current > 0 ? <Button variant="secondary" onClick={() => { onApply(0); onClose(); }}>{tr("حذف تخفیف")}</Button> : null}
      </div>
    }>
      <div className="space-y-3 pt-2">
        <Segmented label={tr("نوع تخفیف")} value={mode} onChange={(m) => { setMode(m); setV(null); }} options={[{ value: "amount", label: tr("مبلغ") }, { value: "percent", label: tr("درصد") }]} />
        <NumberField label={mode === "amount" ? tr("مبلغ تخفیف") : tr("درصد تخفیف")} value={v} onChange={setV} unit={mode === "amount"} error={err} hint={tr("مبلغ پایه: {base}", { base: fmt.money(base) })} />
      </div>
    </Sheet>
  );
}

export { findVariant, unitPriceOf };
