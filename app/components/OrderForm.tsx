"use client";
import { useState } from "react";
import { CartLines, lineTotal } from "@/components/CartLines";
import { Icon } from "@/components/Icon";
import { CustomerPicker, DiscountEditor, VariantPicker } from "@/components/Pickers";
import { Scanner } from "@/components/Scanner";
import { Sheet } from "@/components/Sheet";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, Money, Notice, NumberField, Panel, Section, TextField, KV, Sep } from "@/components/ui";
import { customerDebt, orderTotals } from "@/lib/data/orders";
import { findByBarcode, findVariant, unitPriceOf } from "@/lib/data/products";
import { useActions, useData } from "@/lib/data/store";
import { vid } from "@/lib/fixtures/products";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Order, OrderLine, Source } from "@/lib/types";

const SOURCES: Source[] = ["whatsapp", "telegram", "instagram", "walkin", "other"];

export function OrderForm({ editing }: { editing?: Order }) {
  const { tr, t, fmt, privacy, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const preCustomer = q.get("customer");

  const [customerId, setCustomerId] = useState<string | null>(editing?.customerId ?? (state === "error" ? null : preCustomer ?? null));
  const [lines, setLines] = useState<OrderLine[]>(() => {
    if (editing) return editing.lines.map((l) => ({ ...l }));
    const pk = (p: string, s: string, c: string, qty = 1): OrderLine => ({ variantId: vid(p, s, c), qty, unitPrice: data.products.find((x) => x.id === p)!.price, discount: 0 });
    if (state === "oversell") return [pk("p-001", "L", "مشکی", 2)];
    if (state === "error") return [pk("p-007", "فری‌سایز", "قرمز")];
    return [];
  });
  const [draftBanner, setDraftBanner] = useState(state === "draft");
  const [source, setSource] = useState<Source>(editing?.source ?? "whatsapp");
  const [fee, setFee] = useState<number | null>(editing?.deliveryFee ?? null);
  const [invDisc, setInvDisc] = useState(editing?.invoiceDiscount ?? 0);
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [allowNeg, setAllowNeg] = useState(false);
  const [pickCustomer, setPickCustomer] = useState(state === "duplicate-phone");
  const [pickVariant, setPickVariant] = useState(false);
  const [scan, setScan] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [tried, setTried] = useState(state === "error");
  const [saved, setSaved] = useState<number | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [refundTo, setRefundTo] = useState<"refund" | "credit">("refund");
  const [scanMsg, setScanMsg] = useState("");

  const customer = data.customers.find((c) => c.id === customerId);
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const lineDisc = lines.reduce((s, l) => s + l.discount, 0);
  const total = Math.max(0, subtotal - lineDisc - invDisc + (fee ?? 0));
  const oversold = lines.some((l) => {
    const f = findVariant(data.products, l.variantId);
    return f ? l.qty > f.variant.onHand - f.variant.reserved : false;
  });
  const margin = lines.reduce((s, l) => {
    const f = findVariant(data.products, l.variantId);
    return s + (f ? lineTotal(l) - f.product.avgCost * l.qty : 0);
  }, 0) - invDisc;

  const reason = lines.length === 0 ? tr("یک کالا اضافه کنید") : oversold && !allowNeg ? tr("برای ادامه، «ادامه با موجودی منفی» را روشن کنید") : "";
  const customerError = tried && !customerId ? tr("مشتری را انتخاب کنید") : "";

  function addVariant(pid: string, vId: string) {
    const f = findVariant(data.products, vId);
    if (!f) return;
    void pid;
    setLines((ls) => {
      const i = ls.findIndex((l) => l.variantId === vId);
      if (i >= 0) return ls.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, { variantId: vId, qty: 1, unitPrice: unitPriceOf(f.product, f.variant), discount: 0 }];
    });
  }
  function onScan(code: string) {
    const f = findByBarcode(data.products, code);
    if (!f) { setScanMsg(tr("بارکد {code} پیدا نشد", { code: fmt.digits(code) })); return; }
    setScanMsg("");
    addVariant(f.product.id, f.variant.id);
    setScan(false);
  }
  function save() {
    setTried(true);
    if (!customerId || reason) return;
    if (editing) {
      actions.updateOrder(editing.number, { customerId, source, lines, invoiceDiscount: invDisc, deliveryFee: fee ?? 0, notes });
      toast(tr("تغییرات ذخیره شد"));
      setSaved(editing.number);
      return;
    }
    const n = actions.createOrder({ customerId, source, lines, invoiceDiscount: invDisc, deliveryFee: fee ?? 0, notes });
    setSaved(n);
  }
  const paidAny = editing ? orderTotals(editing).paid > 0 : false;

  if (editing && editing.status !== "new") {
    return (
      <Screen header={<WorkHeader title={tr("ویرایش سفارش {number}", { number: fmt.id(editing.number) })} closeHref={`/orders/${editing.number}`} />}>
        <div className="p-4"><Notice tone="warn">{tr("فقط سفارش‌های جدید قابل ویرایش‌اند.")}</Notice></div>
      </Screen>
    );
  }

  const title = editing ? tr("ویرایش سفارش {number}", { number: fmt.id(editing.number) }) : tr("سفارش جدید");
  return (
    <Screen
      header={<WorkHeader title={title} closeHref={editing ? `/orders/${editing.number}` : "/orders"} />}
      bar={
        <div className="space-y-2">
          <div className="flex items-center justify-between"><span className="text-sm font-semibold text-muted">{tr("جمع کل")}</span><span className="text-base font-semibold"><Money v={total} /></span></div>
          <Button full size="lg" disabled={!!reason} onClick={save}>{editing ? tr("ذخیره تغییرات") : tr("ثبت سفارش و رزرو موجودی")}</Button>
          {reason ? <p className="text-center text-sm font-normal text-muted" role="status">{reason}</p> : null}
        </div>
      }
      barHeight="12rem"
    >
      {draftBanner ? (
        <div className="px-4 pt-3">
          <Notice icon="file" action={
            <span className="flex gap-1">
              <Button size="sm" onClick={() => { setLines([{ variantId: vid("p-005", "M", "سفید"), qty: 1, unitPrice: 1_350_000, discount: 0 }, { variantId: vid("p-007", "فری‌سایز", "آبی"), qty: 1, unitPrice: 800_000, discount: 0 }]); setCustomerId("c-005"); setDraftBanner(false); }}>{tr("ادامه")}</Button>
              <Button size="sm" variant="secondary" onClick={() => setDraftBanner(false)}>{tr("شروع تازه")}</Button>
            </span>
          }>
            
            {tr("پیش‌نویس ناتمام دارید:")} {fmt.id(2)}  {tr("کالا")}
          </Notice>
        </div>
      ) : null}

      <Section title={tr("مشتری")}>
        <button type="button" onClick={() => setPickCustomer(true)}
          className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-panel px-4 py-2 text-start hover:bg-soft ${customerError ? "border-2 border-danger" : "border-line"}`}>
          <Icon name="user" className="text-muted" />
          {customer ? (
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{customer.name}</span>
              <span className="block text-sm text-muted">{customer.phone ? <bdi dir="ltr">{fmt.digits(customer.phone)}</bdi> : tr("بدون شماره")}{customerDebt(data.orders, customer.id) > 0 ? <><Sep />{tr("بدهی فعلی:")} <Money v={customerDebt(data.orders, customer.id)} /></> : null}</span>
            </span>
          ) : <span className="flex-1 font-semibold text-blue-text">{tr("انتخاب مشتری")}</span>}
          <Icon name="chevron" size={18} className="text-muted" />
        </button>
        {customerError ? <p className="mt-1 flex items-center gap-1 text-sm font-normal text-danger" role="alert"><Icon name="alert" size={16} />{customerError}</p> : null}
      </Section>

      <Section title={tr("کالاها")} action={
        <span className="flex gap-1">
          <Button size="sm" variant="secondary" icon="barcode" onClick={() => setScan(true)}>{tr("اسکن")}</Button>
          <Button size="sm" icon="plus" onClick={() => setPickVariant(true)}>{tr("افزودن کالا")}</Button>
        </span>
      }>
        {lines.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-8 text-center text-muted">{tr("هنوز کالایی اضافه نشده")}</p> : <CartLines lines={lines} onChange={setLines} allowNegative={allowNeg} onAllowNegative={setAllowNeg} />}
      </Section>

      <Section title={tr("منبع سفارش")}>
        <div role="group" aria-label={tr("منبع سفارش")} className="flex flex-wrap gap-2">
          {SOURCES.map((s) => <Chip key={s} selected={source === s} onClick={() => setSource(s)}>{t(`src.${s}` as Key)}</Chip>)}
        </div>
      </Section>

      <Section className="space-y-3">
        <NumberField label={tr("هزینهٔ ارسال")} value={fee} onChange={setFee} unit placeholder={fmt.num(0)} />
        <div>
          <p className="mb-1 text-sm font-semibold">{tr("تخفیف فاکتور")}</p>
          <button type="button" onClick={() => setDiscOpen(true)} className="flex min-h-11 w-full items-center justify-between rounded-lg border border-line bg-panel px-3 hover:bg-soft">
            <span className={invDisc ? "font-semibold" : "text-muted"}>{invDisc ? <Money v={invDisc} /> : tr("بدون تخفیف")}</span>
            <span className="text-sm font-semibold text-blue-text">{invDisc ? tr("ویرایش") : tr("افزودن")}</span>
          </button>
        </div>
        <TextField label={tr("یادداشت")} value={notes} onChange={setNotes} placeholder={tr("مثلاً: ارسال با پیک")} />
      </Section>

      <Section title={tr("خلاصه")}>
        <Panel className="p-4">
          <KV k={tr("جمع کالاها")} v={<Money v={subtotal} />} />
          {lineDisc > 0 ? <KV k={tr("تخفیف کالاها")} v={<Money v={-lineDisc} />} /> : null}
          {invDisc > 0 ? <KV k={tr("تخفیف فاکتور")} v={<Money v={-invDisc} />} /> : null}
          {(fee ?? 0) > 0 ? <KV k={tr("هزینهٔ ارسال")} v={<Money v={fee ?? 0} />} /> : null}
          <div className="mt-1 border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={total} />} /></div>
          {!privacy ? <div className="mt-1 border-t border-dashed border-line pt-2"><KV k={tr("سود این سفارش")} v={<Money v={margin} />} /></div> : null}
        </Panel>
      </Section>

      {editing ? (
        <Section>
          <Button variant="danger" full icon="trash" onClick={() => setCancelOpen(true)}>{tr("لغو سفارش {number}", { number: fmt.id(editing.number) })}</Button>
        </Section>
      ) : null}

      <CustomerPicker open={pickCustomer} onClose={() => setPickCustomer(false)} onPick={(c) => setCustomerId(c.id)} initialNew={state === "duplicate-phone" ? { name: "مریم", phone: "09121234567" } : undefined} />
      <VariantPicker open={pickVariant} onClose={() => setPickVariant(false)} onPick={(p, v) => addVariant(p.id, v.id)} />
      <Sheet open={scan} onClose={() => { setScan(false); setScanMsg(""); }} title={tr("اسکن بارکد")}>
        <div className="space-y-3 pt-2">
          <Scanner onScan={onScan} onManual={() => { setScan(false); setPickVariant(true); }} />
          {scanMsg ? <Notice tone="warn">{scanMsg}</Notice> : null}
        </div>
      </Sheet>
      {discOpen ? <DiscountEditor open onClose={() => setDiscOpen(false)} title={tr("تخفیف فاکتور")} base={subtotal - lineDisc} current={invDisc} onApply={setInvDisc} /> : null}

      <Sheet open={saved !== null} onClose={() => setSaved(null)} title={editing ? tr("تغییرات ذخیره شد") : tr("سفارش {saved} ثبت شد", { saved: fmt.id(saved ?? 0) })}
        footer={
          <div className="flex flex-col gap-2">
            <Button href={`/orders/${saved}?sheet=payment`} size="lg">{tr("ثبت پرداخت برای سفارش {saved}", { saved: fmt.id(saved ?? 0) })}</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button href={`/orders/${saved}/invoice`} variant="secondary">{tr("ارسال فاکتور {saved}", { saved: fmt.id(saved ?? 0) })}</Button>
              <Button href="/orders" variant="secondary">{tr("بازگشت به سفارش‌ها")}</Button>
            </div>
          </div>
        }>
        <p className="py-3 text-base">{editing ? tr("تغییرات سفارش ذخیره شد.") : tr("موجودی کالاهای این سفارش رزرو شد.")}</p>
      </Sheet>

      <Sheet open={cancelOpen} onClose={() => setCancelOpen(false)} tone="danger" title={tr("لغو سفارش {number}؟", { number: fmt.id(editing?.number ?? 0) })}
        footer={
          <div className="flex gap-2">
            <Button variant="danger" full disabled={!cancelReason.trim()} onClick={() => {
              if (!editing) return;
              actions.cancelOrder(editing.number, cancelReason, paidAny ? refundTo : null);
              setCancelOpen(false);
              toast(tr("سفارش {number} لغو شد", { number: fmt.id(editing.number) }));
            }}>{tr("لغو سفارش {number}", { number: fmt.id(editing?.number ?? 0) })}</Button>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>{tr("انصراف")}</Button>
          </div>
        }>
        <div className="space-y-3 pt-2">
          <p className="text-sm text-muted">{tr("موجودی رزروشده آزاد می‌شود. لغو قابل بازگشت نیست.")}</p>
          <TextField label={tr("دلیل لغو")} value={cancelReason} onChange={setCancelReason} />
          {paidAny ? (
            <div className="space-y-2" role="radiogroup" aria-label={tr("پرداخت‌های ثبت‌شده")}>
              <p className="text-sm font-semibold">{tr("این سفارش پرداخت دارد؛ با آن چه شود؟")}</p>
              <Chip selected={refundTo === "refund"} onClick={() => setRefundTo("refund")}>{tr("بازپرداخت به مشتری")}</Chip>
              <Chip selected={refundTo === "credit"} onClick={() => setRefundTo("credit")}>{tr("اعتبار مشتری")}</Chip>
            </div>
          ) : null}
        </div>
      </Sheet>
    </Screen>
  );
}
