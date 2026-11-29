"use client";
import { useState } from "react";
import { CartLines, type CartLine } from "@/components/CartLines";
import { cartLineOf } from "@/components/OrderForm";
import { Icon } from "@/components/Icon";
import { CustomerPicker, DiscountEditor, VariantPicker } from "@/components/Pickers";
import { Scanner } from "@/components/Scanner";
import { Sheet } from "@/components/Sheet";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, KV, Money, Notice, NumberField, Panel, Section } from "@/components/ui";
import { isDomainError, useErrorText } from "@/components/errors";
import { useRun } from "@/lib/data/provider";
import type { CustomerRow } from "@/lib/db/repositories/parties";
import { useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method } from "@/lib/types";

type PayRow = { method: Method; amount: number | null };
type Shortage = { variantId: string; available: number; requested: number };

export function QuickSaleScreen() {
  const { tr, t, fmt } = useSession();
  const run = useRun();
  const errorText = useErrorText();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [rows, setRows] = useState<PayRow[]>([{ method: "cash", amount: null }]);
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  const customerId = customer?.id ?? null;
  const [notFound, setNotFound] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [custOpen, setCustOpen] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [allowNeg, setAllowNeg] = useState(false);
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const [done, setDone] = useState<{ n: number; total: number; remaining: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [shortages, setShortages] = useState<Shortage[] | null>(null);

  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice - l.discount, 0);
  const total = Math.max(0, subtotal - discount);
  const others = rows.slice(1).reduce((s, r) => s + (r.amount ?? 0), 0);
  const amounts = rows.map((r, i) => (i === 0 ? r.amount ?? Math.max(0, total - others) : r.amount ?? 0));
  const paid = amounts.reduce((s, a) => s + a, 0);
  const remaining = Math.max(0, total - paid);
  const over = paid > total;
  const oversold = lines.some((l) => l.qty > l.available);

  const reason = lines.length === 0 ? tr("یک کالا اضافه کنید") : over ? tr("مبلغ پرداختی از جمع کل بیشتر است") : remaining > 0 && !customerId ? tr("برای فروش نسیه، مشتری را انتخاب کنید") : oversold && !allowNeg ? tr("برای ادامه، «ادامه با موجودی منفی» را روشن کنید") : "";

  function add(name: string, v: Parameters<typeof cartLineOf>[1]) {
    setLines((ls) => {
      const i = ls.findIndex((l) => l.variantId === v.id);
      if (i >= 0) return ls.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, cartLineOf(name, v)];
    });
    setFlash((fl) => ({ id: v.id, n: (fl?.n ?? 0) + 1 }));
  }
  async function scan(code: string) {
    const r = await run((x) => x.catalog.findByBarcode(code));
    if (!r.ok || !r.value || r.value.product.archived) { setNotFound(code); return; }
    add(r.value.product.name, r.value.variant);
  }
  async function save(confirmOversell: boolean) {
    if (reason && !confirmOversell) return;
    setSaving(true);
    setSaveError("");
    const r = await run((x) => x.orders.createOrder({
      customerId, source: "walkin", quick: true, lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount })),
      invoiceDiscount: discount, deliveryFee: 0, payments: rows.map((row, i) => ({ method: row.method, amount: amounts[i] })), confirmOversell,
    }));
    setSaving(false);
    if (r.ok) { setDone({ n: r.value, total, remaining }); return; }
    if (isDomainError(r.error, "insufficient_stock")) setShortages((r.error.details.shortages as Shortage[]) ?? []);
    else setSaveError(errorText(r.error));
  }
  function reset() {
    setLines([]); setDiscount(0); setRows([{ method: "cash", amount: null }]); setCustomer(null); setDone(null); setAllowNeg(false);
  }
  const doneN = done?.n ?? 0;

  return (
    <Screen
      header={<WorkHeader title={t("nav.quick")} closeHref="/" />}
      bar={
        <div className="space-y-2">
          <div className="flex items-center justify-between"><span className="text-sm font-semibold text-muted">{tr("جمع کل")}</span><span className="text-base font-semibold"><Money v={total} /></span></div>
          <Button full size="lg" loading={saving} disabled={!!reason} onClick={() => void save(allowNeg)}>{tr("ثبت فروش")}</Button>
          {reason ? <p className="text-center text-sm font-normal text-muted" role="status">{reason}</p> : null}
        </div>
      }
      barHeight="12rem"
    >
      {saveError ? <div className="px-4 pt-3"><Notice tone="danger">{saveError}</Notice></div> : null}
      <Section>
        <Scanner onScan={(c) => void scan(c)} onManual={() => setManual(true)} compact />
      </Section>

      <Section title={tr("سبد فروش")}>
        {lines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line bg-panel py-8 text-center text-muted">{tr("با اسکن بارکد برچسب، کالا اضافه می‌شود")}</p>
        ) : (
          <CartLines lines={lines} onChange={setLines} allowNegative={allowNeg} onAllowNegative={setAllowNeg} flash={flash} />
        )}
      </Section>

      {lines.length > 0 ? (
        <>
          <Section>
            <Panel className="p-4">
              <KV k={tr("جمع کالاها")} v={<Money v={subtotal} />} />
              <div className="flex items-center justify-between gap-2 py-1 text-sm">
                <span className="text-muted">{tr("تخفیف")}</span>
                <button type="button" onClick={() => setDiscOpen(true)} className="inline-flex min-h-11 items-center gap-1 font-semibold text-blue-text"><Icon name="tag" size={16} />{discount ? <Money v={-discount} /> : tr("افزودن تخفیف")}</button>
              </div>
              <div className="border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={total} />} /></div>
            </Panel>
          </Section>

          <Section title={tr("پرداخت")}>
            <div className="space-y-3">
              {rows.map((r, i) => (
                <div key={i} className="space-y-2 card p-3">
                  <div role="radiogroup" aria-label={tr("روش پرداخت {i}", { i: fmt.id(i + 1) })} className="flex flex-wrap items-center gap-2">
                    {(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={r.method === m} onClick={() => setRows(rows.map((x, k) => (k === i ? { ...x, method: m } : x)))}>{t(`m.${m}` as Key)}</Chip>)}
                    {i > 0 ? <button type="button" aria-label={tr("حذف ردیف پرداخت")} onClick={() => setRows(rows.filter((_, k) => k !== i))} className="ms-auto inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button> : null}
                  </div>
                  <NumberField label={tr("مبلغ {Key}", { Key: t(`m.${r.method}` as Key) })} value={amounts[i]} unit onChange={(v) => setRows(rows.map((x, k) => (k === i ? { ...x, amount: v ?? 0 } : x)))} />
                </div>
              ))}
              {rows.length < 3 ? <Button variant="secondary" icon="plus" onClick={() => setRows([...rows, { method: "card", amount: null }])}>{tr("تقسیم پرداخت")}</Button> : null}
              <p className={`text-sm font-semibold ${remaining > 0 ? "text-warn" : "text-muted"}`} role="status">{tr("باقی‌مانده:")} <Money v={remaining} /></p>
              {remaining > 0 ? (
                <div className="space-y-1">
                  <button type="button" onClick={() => setCustOpen(true)} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-panel px-4 text-start hover:bg-soft ${!customerId ? "border-2 border-warn" : "border-line"}`}>
                    <Icon name="user" className="text-muted" />
                    <span className="flex-1 font-semibold">{customer ? customer.name : tr("انتخاب مشتری")}</span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </button>
                  {!customerId ? <Notice tone="warn">{tr("برای فروش نسیه، مشتری را انتخاب کنید.")}</Notice> : null}
                </div>
              ) : null}
            </div>
          </Section>
        </>
      ) : null}

      <VariantPicker open={manual} onClose={() => setManual(false)} onPick={(p, v) => add(p.name, v)} />
      <CustomerPicker open={custOpen} onClose={() => setCustOpen(false)} onPick={setCustomer} />
      {discOpen ? <DiscountEditor open onClose={() => setDiscOpen(false)} title={tr("تخفیف فروش")} base={subtotal} current={discount} onApply={setDiscount} /> : null}

      <Sheet open={!!notFound} onClose={() => setNotFound(null)} title={tr("بارکد {notFound} پیدا نشد", { notFound: notFound ?? "" })}
        footer={<div className="flex flex-col gap-2">
          <Button href={`/products/new?barcode=${notFound}`} size="lg">{tr("ساخت محصول با این بارکد")}</Button>
          <Button variant="secondary" onClick={() => { setNotFound(null); setManual(true); }}>{tr("جستجو با نام")}</Button>
        </div>}>
        <p className="py-3">{tr("این بارکد")} <bdi dir="ltr" className="font-semibold">{notFound}</bdi>  {tr("در محصولات ثبت نشده است.")}</p>
      </Sheet>

      <Sheet open={shortages !== null} onClose={() => setShortages(null)} title={tr("موجودی کافی نیست")}
        footer={<div className="flex gap-2">
          <Button full size="lg" onClick={() => { setShortages(null); setAllowNeg(true); void save(true); }}>{tr("ادامه با موجودی منفی")}</Button>
          <Button variant="secondary" size="lg" onClick={() => setShortages(null)}>{tr("بازگشت")}</Button>
        </div>}>
        <ul className="space-y-2 pt-2">
          {(shortages ?? []).map((sh) => {
            const l = lines.find((x) => x.variantId === sh.variantId);
            return <li key={sh.variantId} className="rounded-lg border border-line bg-surface p-3 text-sm"><p className="font-semibold">{l?.productName} <bdi>{fmt.id(l?.size ?? "")}</bdi> {l?.color}</p><p className="font-semibold text-warn">{tr("درخواست {r}، موجود {a}", { r: fmt.id(sh.requested), a: fmt.id(Math.max(sh.available, 0)) })}</p></li>;
          })}
        </ul>
      </Sheet>

      <Sheet open={done !== null} onClose={() => setDone(null)} title={tr("فروش {doneN} ثبت شد", { doneN: fmt.id(doneN) })}
        footer={<div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Button href={`/orders/invoice/?n=${doneN}`} size="lg" icon="file">{tr("فاکتور {doneN}", { doneN: fmt.id(doneN) })}</Button>
            <Button variant="secondary" size="lg" icon="bolt" onClick={reset}>{tr("فروش جدید")}</Button>
          </div>
          {done && done.remaining > 0 ? <Button href={`/orders/installments/?n=${doneN}`} variant="secondary">{tr("ایجاد خطهٔ اقساط")}</Button> : null}
          <Button href={`/orders/view/?n=${doneN}`} variant="ghost">{tr("جزئیات فروش {doneN}", { doneN: fmt.id(doneN) })}</Button>
        </div>}>
        <p className="py-3">{tr("فروش")} <Money v={done?.total ?? 0} />  {tr("ثبت شد و موجودی کسر شد.")}</p>
      </Sheet>
    </Screen>
  );
}
