"use client";
import { useState } from "react";
import { useErrorText, isDomainError } from "@/components/errors";
import { ErrorBox, Skeleton } from "@/components/States";
import { useQuery, useRepo, useRun } from "@/lib/data/provider";
import type { ProductListItem, ProductRow, VariantRow } from "@/lib/db/repositories/catalog";
import type { CustomerRow } from "@/lib/db/repositories/parties";
import { toLatinDigits } from "@/lib/format";
import { useSession } from "@/lib/session";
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
export function VariantPicker({ open, onClose, onPick, hideStock, title }: { open: boolean; onClose: () => void; onPick: (p: ProductRow, v: VariantRow) => void; hideStock?: boolean; title?: string }) {
  const { tr, fmt } = useSession();
  title ??= tr("انتخاب کالا");
  const [text, setText] = useState("");
  const [pid, setPid] = useState<string | null>(null);
  const list = useQuery((r) => (open && !pid ? r.catalog.listProducts({ q: text, limit: 12 }) : Promise.resolve([] as ProductListItem[])), [open, pid, text]);
  const prod = useQuery((r) => (open && pid ? r.catalog.getProduct(pid) : Promise.resolve(null)), [open, pid]);
  const product = prod.data ?? null;
  const close = () => { setPid(null); setText(""); onClose(); };
  return (
    <Sheet open={open} onClose={close} title={pid && product ? product.name : title}>
      {pid ? (
        <div className="space-y-3 pt-2">
          <button type="button" onClick={() => setPid(null)} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-text"><Icon name="back" size={18} />{tr("همهٔ محصولات")}</button>
          {prod.error ? <ErrorBox error={prod.error} onRetry={prod.reload} /> : !product ? <Skeleton rows={2} card={false} /> : (
            <>
              <p className="text-sm text-muted">{tr("قیمت:")} <Money v={product.price} /></p>
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-1 text-center text-sm">
                  <thead>
                    <tr><th scope="col"><span className="sr-only">{tr("سایز / رنگ")}</span></th>{product.colors.map((c) => <th key={c} scope="col" className="px-1 text-xs font-semibold text-muted">{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {product.sizes.map((sz) => (
                      <tr key={sz}>
                        <th scope="row" className="pe-1 text-xs font-semibold text-muted"><bdi>{fmt.id(sz)}</bdi></th>
                        {product.colors.map((c) => {
                          const v = product.variants.find((x) => x.size === sz && x.color === c && !x.archived);
                          if (!v) return <td key={c}><span className="block min-h-11 rounded-lg border border-dashed border-line" aria-hidden="true" /></td>;
                          const av = v.available;
                          const low = v.onHand > 0 && av <= v.threshold;
                          return (
                            <td key={c}>
                              <button type="button" onClick={() => { onPick(product, v); close(); }} aria-label={`${sz} ${c}${hideStock ? "" : tr("، موجود {av}", { av })}`}
                                className={`flex min-h-11 w-full min-w-14 flex-col items-center justify-center rounded-lg border px-1 ${av <= 0 ? "border-dashed border-muted bg-surface text-muted" : low ? "border-warn bg-warn-soft text-warn" : "border-line bg-panel"} hover:bg-soft active:bg-line`}>
                                {hideStock ? <Icon name="plus" size={16} /> : <span className="font-semibold"><bdi>{fmt.id(Math.max(av, 0))}</bdi></span>}
                                {!hideStock && av <= 0 ? <span className="text-[10px] leading-none">{tr("ناموجود")}</span> : null}
                                {!hideStock && av > 0 && low ? <span className="text-[10px] leading-none">{tr("کم")}</span> : null}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          <SearchBox value={text} onChange={setText} placeholder={tr("نام محصول یا بارکد")} label="variant" />
          {list.error ? <ErrorBox error={list.error} onRetry={list.reload} /> : list.data === undefined ? <Skeleton rows={3} card={false} /> : (
            <ul className="divide-y divide-line">
              {list.data.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setPid(p.id)} className="flex min-h-14 w-full items-center gap-3 py-2 text-start hover:bg-soft">
                    <Thumb name={p.name} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="text-sm text-muted"><Money v={p.price} /></span></span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </button>
                </li>
              ))}
              {list.data.length === 0 ? <li className="py-6 text-center text-muted">{tr("محصولی پیدا نشد")}</li> : null}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function CustomerPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (c: CustomerRow) => void }) {
  const { tr } = useSession();
  const run = useRun();
  const repo = useRepo();
  const errorText = useErrorText();
  const [text, setText] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [phoneErr, setPhoneErr] = useState("");
  const [existing, setExisting] = useState<CustomerRow | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useQuery((r) => (open && !creating ? r.parties.listCustomers({ q: text, limit: 10 }) : Promise.resolve([] as CustomerRow[])), [open, creating, text]);
  const close = () => { setCreating(false); setExisting(null); setErr(""); setPhoneErr(""); onClose(); };
  async function save() {
    if (!name.trim()) { setErr(tr("نام مشتری را وارد کنید")); return; }
    setBusy(true);
    setPhoneErr("");
    const r = await run((x) => x.parties.addCustomer(name.trim(), toLatinDigits(phone).trim() || undefined));
    setBusy(false);
    if (r.ok) { onPick(r.value); close(); return; }
    if (isDomainError(r.error, "phone_taken")) {
      const id = String(r.error.details.existingId ?? "");
      setExisting(id ? await repo.parties.getCustomer(id).catch(() => null) : null);
    }
    setPhoneErr(errorText(r.error));
  }
  return (
    <Sheet open={open} onClose={close} title={creating ? tr("مشتری جدید") : tr("انتخاب مشتری")}>
      {creating ? (
        <div className="space-y-3 pt-2">
          <TextField label={tr("نام مشتری")} value={name} onChange={(v) => { setName(v); setErr(""); }} error={err} />
          <TextField label={tr("شمارهٔ تلفن")} value={phone} onChange={(v) => { setPhone(v); setPhoneErr(""); setExisting(null); }} dir="ltr" hint={tr("مثال: ۰۹۱۲۱۲۳۴۵۶۷")} error={existing ? undefined : phoneErr || undefined} />
          {existing ? (
            <Notice tone="warn" action={<Button size="sm" onClick={() => { onPick(existing); close(); }}>{tr("استفاده از")} {existing.name}</Button>}>
              {tr("این شماره قبلاً ثبت شده:")} {existing.name}{tr(". استفاده شود؟")}
            </Notice>
          ) : null}
          <div className="flex gap-2 pt-1">
            <Button full loading={busy} disabled={!!existing} onClick={save}>{tr("ذخیرهٔ مشتری")}</Button>
            <Button variant="secondary" onClick={() => setCreating(false)}>{tr("بازگشت")}</Button>
          </div>
          {existing ? <p className="text-sm text-muted">{tr("برای ثبت مشتری جدید، شمارهٔ دیگری وارد کنید.")}</p> : null}
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          <SearchBox value={text} onChange={setText} placeholder={tr("نام یا شمارهٔ تلفن")} label="customer" />
          <button type="button" onClick={() => setCreating(true)} className="flex min-h-12 w-full items-center gap-2 rounded-lg px-1 font-semibold text-blue-text hover:bg-soft"><Icon name="plus" size={20} />{tr("مشتری جدید")}</button>
          {!text ? <p className="text-xs font-semibold text-muted">{tr("مشتریان")}</p> : null}
          {list.error ? <ErrorBox error={list.error} onRetry={list.reload} /> : list.data === undefined ? <Skeleton rows={3} card={false} /> : (
            <ul className="divide-y divide-line">
              {list.data.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => { onPick(c); close(); }} className="flex min-h-14 w-full items-center gap-3 py-2 text-start hover:bg-soft">
                    <span className="flex size-10 items-center justify-center rounded-full bg-soft text-muted"><Icon name="user" size={20} /></span>
                    <span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span><span className="text-sm text-muted">{c.phone ? <Digits v={c.phone} /> : tr("بدون شماره")}{c.city ? <><Sep />{c.city}</> : null}</span></span>
                  </button>
                </li>
              ))}
              {list.data.length === 0 ? <li className="py-6 text-center text-muted">{tr("مشتری پیدا نشد؛ «مشتری جدید» را بزنید")}</li> : null}
            </ul>
          )}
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

