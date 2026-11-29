"use client";
import { useState } from "react";
import { CartLines } from "@/components/CartLines";
import { Icon } from "@/components/Icon";
import { CustomerPicker, DiscountEditor, VariantPicker } from "@/components/Pickers";
import { Scanner } from "@/components/Scanner";
import { Sheet } from "@/components/Sheet";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, KV, Money, Notice, NumberField, Panel, Section } from "@/components/ui";
import { findByBarcode, findVariant, unitPriceOf } from "@/lib/data/products";
import { useActions, useData } from "@/lib/data/store";
import { vid } from "@/lib/fixtures/products";
import { UNKNOWN_BARCODE } from "@/lib/fixtures/products";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method, OrderLine } from "@/lib/types";

type PayRow = { method: Method; amount: number | null };

export function QuickSaleScreen() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const line = (p: string, s: string, c: string, qty = 1): OrderLine => {
    const pr = data.products.find((x) => x.id === p)!;
    return { variantId: vid(p, s, c), qty, unitPrice: pr.price, discount: 0 };
  };

  const [lines, setLines] = useState<OrderLine[]>(() => {
    if (state === "cart") return [line("p-001", "S", "مشکی"), line("p-003", "40", "آبی روشن")];
    if (state === "credit-blocked") return [line("p-005", "M", "سفید")];
    if (state === "oversell") return [line("p-001", "L", "مشکی", 2)];
    if (state === "split-payment" || state === "success") return [line("p-001", "M", "مشکی"), line("p-007", "فری‌سایز", "آبی")];
    return [];
  });
  const [discount, setDiscount] = useState(0);
  const [rows, setRows] = useState<PayRow[]>(() => {
    if (state === "credit-blocked") return [{ method: "cash", amount: 1_000_000 }];
    if (state === "split-payment") return [{ method: "cash", amount: 2_000_000 }, { method: "card", amount: null }];
    return [{ method: "cash", amount: null }];
  });
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [denied, setDenied] = useState(state === "permission-denied");
  const [notFound, setNotFound] = useState<string | null>(state === "not-found" ? UNKNOWN_BARCODE : null);
  const [manual, setManual] = useState(false);
  const [custOpen, setCustOpen] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [allowNeg, setAllowNeg] = useState(false);
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const [done, setDone] = useState<number | null>(state === "success" ? data.nextNumber : null);
  const [lastSaved, setLastSaved] = useState<number | null>(null);

  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice - l.discount, 0);
  const total = Math.max(0, subtotal - discount);
  const others = rows.slice(1).reduce((s, r) => s + (r.amount ?? 0), 0);
  const amounts = rows.map((r, i) => (i === 0 ? r.amount ?? Math.max(0, total - others) : r.amount ?? 0));
  const paid = amounts.reduce((s, a) => s + a, 0);
  const remaining = Math.max(0, total - paid);
  const over = paid > total;
  const oversold = lines.some((l) => { const f = findVariant(data.products, l.variantId); return f ? l.qty > f.variant.onHand - f.variant.reserved : false; });
  const customer = data.customers.find((c) => c.id === customerId);

  const reason = lines.length === 0 ? tr("یک کالا اضافه کنید") : over ? tr("مبلغ پرداختی از جمع کل بیشتر است") : remaining > 0 && !customerId ? tr("برای فروش نسیه، مشتری را انتخاب کنید") : oversold && !allowNeg ? tr("برای ادامه، «ادامه با موجودی منفی» را روشن کنید") : "";

  function add(variantId: string) {
    const f = findVariant(data.products, variantId);
    if (!f) return;
    setLines((ls) => {
      const i = ls.findIndex((l) => l.variantId === variantId);
      if (i >= 0) return ls.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, { variantId, qty: 1, unitPrice: unitPriceOf(f.product, f.variant), discount: 0 }];
    });
    setFlash((fl) => ({ id: variantId, n: (fl?.n ?? 0) + 1 }));
  }
  function scan(code: string) {
    const f = findByBarcode(data.products, code);
    if (!f) { setNotFound(code); return; }
    add(f.variant.id);
  }
  function save() {
    if (reason) return;
    const n = actions.createOrder({
      customerId, source: "walkin", quick: true, lines, invoiceDiscount: discount, deliveryFee: 0,
      payments: rows.map((r, i) => ({ method: r.method, amount: amounts[i] })),
    });
    setLastSaved(n);
    setDone(n);
  }
  function reset() {
    setLines([]); setDiscount(0); setRows([{ method: "cash", amount: null }]); setCustomerId(null); setDone(null); setAllowNeg(false);
  }
  const doneN = done ?? 0;
  const linkN = lastSaved ?? 1051;

  return (
    <Screen
      header={<WorkHeader title={t("nav.quick")} closeHref="/" />}
      bar={
        <div className="space-y-2">
          <div className="flex items-center justify-between"><span className="text-sm font-bold text-muted">{tr("جمع کل")}</span><span className="text-xl font-bold"><Money v={total} /></span></div>
          <Button full size="lg" disabled={!!reason} onClick={save}>{tr("ثبت فروش")}</Button>
          {reason ? <p className="text-center text-sm font-medium text-muted" role="status">{reason}</p> : null}
        </div>
      }
      barHeight="12rem"
    >
      <Section>
        <Scanner denied={denied} onAllow={() => setDenied(false)} onScan={scan} onManual={() => setManual(true)} compact />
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
                <button type="button" onClick={() => setDiscOpen(true)} className="inline-flex min-h-11 items-center gap-1 font-bold text-accent"><Icon name="tag" size={16} />{discount ? <Money v={-discount} /> : tr("افزودن تخفیف")}</button>
              </div>
              <div className="border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={total} />} /></div>
            </Panel>
          </Section>

          <Section title={tr("پرداخت")}>
            <div className="space-y-3">
              {rows.map((r, i) => (
                <div key={i} className="space-y-2 rounded-xl border border-line bg-panel p-3">
                  <div role="radiogroup" aria-label={tr("روش پرداخت {i}", { i: fmt.id(i + 1) })} className="flex flex-wrap items-center gap-2">
                    {(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={r.method === m} onClick={() => setRows(rows.map((x, k) => (k === i ? { ...x, method: m } : x)))}>{t(`m.${m}` as Key)}</Chip>)}
                    {i > 0 ? <button type="button" aria-label={tr("حذف ردیف پرداخت")} onClick={() => setRows(rows.filter((_, k) => k !== i))} className="ms-auto inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button> : null}
                  </div>
                  <NumberField label={tr("مبلغ {Key}", { Key: t(`m.${r.method}` as Key) })} value={amounts[i]} unit onChange={(v) => setRows(rows.map((x, k) => (k === i ? { ...x, amount: v ?? 0 } : x)))} />
                </div>
              ))}
              {rows.length < 3 ? <Button variant="secondary" icon="plus" onClick={() => setRows([...rows, { method: "card", amount: null }])}>{tr("تقسیم پرداخت")}</Button> : null}
              <p className={`text-sm font-bold ${remaining > 0 ? "text-warn" : "text-muted"}`} role="status">{tr("باقی‌مانده:")} <Money v={remaining} /></p>
              {remaining > 0 ? (
                <div className="space-y-1">
                  <button type="button" onClick={() => setCustOpen(true)} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-panel px-4 text-start hover:bg-soft ${!customerId ? "border-2 border-warn" : "border-line"}`}>
                    <Icon name="user" className="text-muted" />
                    <span className="flex-1 font-bold">{customer ? customer.name : tr("انتخاب مشتری")}</span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </button>
                  {!customerId ? <Notice tone="warn">{tr("برای فروش نسیه، مشتری را انتخاب کنید.")}</Notice> : null}
                </div>
              ) : null}
            </div>
          </Section>
        </>
      ) : null}

      <VariantPicker open={manual} onClose={() => setManual(false)} onPick={(_, v) => add(v.id)} />
      <CustomerPicker open={custOpen} onClose={() => setCustOpen(false)} onPick={(c) => setCustomerId(c.id)} />
      {discOpen ? <DiscountEditor open onClose={() => setDiscOpen(false)} title={tr("تخفیف فروش")} base={subtotal} current={discount} onApply={setDiscount} /> : null}

      <Sheet open={!!notFound} onClose={() => setNotFound(null)} title={tr("بارکد {notFound} پیدا نشد", { notFound: notFound ?? "" })}
        footer={<div className="flex flex-col gap-2">
          <Button href={`/products/new?barcode=${notFound}`} size="lg">{tr("ساخت محصول با این بارکد")}</Button>
          <Button variant="secondary" onClick={() => { setNotFound(null); setManual(true); }}>{tr("جستجو با نام")}</Button>
        </div>}>
        <p className="py-3">{tr("این بارکد")} <bdi dir="ltr" className="font-bold">{notFound}</bdi>  {tr("در محصولات ثبت نشده است.")}</p>
      </Sheet>

      <Sheet open={done !== null} onClose={() => setDone(null)} title={tr("فروش {doneN} ثبت شد", { doneN: fmt.id(doneN) })}
        footer={<div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Button href={`/orders/${linkN}/invoice`} size="lg" icon="file">{tr("فاکتور {doneN}", { doneN: fmt.id(doneN) })}</Button>
            <Button variant="secondary" size="lg" icon="bolt" onClick={reset}>{tr("فروش جدید")}</Button>
          </div>
          {remaining > 0 && lastSaved ? <Button href={`/orders/${lastSaved}/installments`} variant="secondary">{tr("ایجاد خطهٔ اقساط")}</Button> : null}
          <Button href={`/orders/${linkN}`} variant="ghost">{tr("جزئیات فروش {doneN}", { doneN: fmt.id(doneN) })}</Button>
        </div>}>
        <p className="py-3">{tr("فروش")} <Money v={total} />  {tr("ثبت شد و موجودی کسر شد.")}</p>
      </Sheet>
    </Screen>
  );
}
