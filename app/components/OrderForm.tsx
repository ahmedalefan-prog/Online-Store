"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CartLines, lineTotal, type CartLine } from "@/components/CartLines";
import { Icon } from "@/components/Icon";
import { CustomerPicker, DiscountEditor, VariantPicker } from "@/components/Pickers";
import { Scanner } from "@/components/Scanner";
import { Sheet } from "@/components/Sheet";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, Money, Notice, NumberField, Panel, Section, TextField, KV, Sep } from "@/components/ui";
import { isDomainError, useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { CustomerRow } from "@/lib/db/repositories/parties";
import type { OrderView } from "@/lib/db/repositories/orders";
import type { ProductRow, VariantRow } from "@/lib/db/repositories/catalog";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method, Source } from "@/lib/types";

const SOURCES: Source[] = ["whatsapp", "telegram", "instagram", "walkin", "other"];
type Shortage = { variantId: string; available: number; requested: number };

export const cartLineOf = (productName: string, v: VariantRow): CartLine => ({
  variantId: v.id, productName, size: v.size, color: v.color, qty: 1, unitPrice: v.unitPrice, discount: 0, available: v.available, avgCost: v.avgCost,
});

/** `editing` is an order that is still `new`; its lines already reserve stock, so what they may still take is `available + their own qty`. */
export function OrderForm({ editing, initialLines, customer: customerInit }: { editing?: OrderView; initialLines?: CartLine[]; customer?: CustomerRow | null }) {
  const { tr, t, fmt, privacy, toast } = useSession();
  const q = useQ();
  const router = useRouter();
  const run = useRun();
  const errorText = useErrorText();
  const preId = q.get("customer");
  const pre = useQuery((r) => (preId && !editing ? r.parties.getCustomer(preId) : Promise.resolve(null)), [preId]);

  const [picked, setPicked] = useState<CustomerRow | null | undefined>(undefined);
  const customer = picked !== undefined ? picked : customerInit ?? pre.data ?? null;
  const customerId = customer?.id ?? null;
  const debtQ = useQuery((r) => (customerId ? r.parties.customerDebt(customerId) : Promise.resolve(0)), [customerId]);

  const [lines, setLines] = useState<CartLine[]>(initialLines ?? []);
  const [source, setSource] = useState<Source>(editing?.source ?? "whatsapp");
  const [fee, setFee] = useState<number | null>(editing?.deliveryFee ?? null);
  const [invDisc, setInvDisc] = useState(editing?.invoiceDiscount ?? 0);
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [allowNeg, setAllowNeg] = useState(false);
  const [pickCustomer, setPickCustomer] = useState(false);
  const [pickVariant, setPickVariant] = useState(false);
  const [scan, setScan] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [shortages, setShortages] = useState<Shortage[] | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [refundTo, setRefundTo] = useState<"refund" | "credit">("refund");
  const [refundMethod, setRefundMethod] = useState<Method>("cash");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [scanMsg, setScanMsg] = useState("");

  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const lineDisc = lines.reduce((s, l) => s + l.discount, 0);
  const total = Math.max(0, subtotal - lineDisc - invDisc + (fee ?? 0));
  const oversold = lines.some((l) => l.qty > l.available);
  const margin = lines.reduce((s, l) => s + lineTotal(l) - l.avgCost * l.qty, 0) - invDisc;

  const reason = lines.length === 0 ? tr("یک کالا اضافه کنید") : oversold && !allowNeg ? tr("برای ادامه، «ادامه با موجودی منفی» را روشن کنید") : "";
  const customerError = tried && !customerId ? tr("مشتری را انتخاب کنید") : "";

  function addVariant(name: string, v: VariantRow) {
    setLines((ls) => {
      const i = ls.findIndex((l) => l.variantId === v.id);
      if (i >= 0) return ls.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, cartLineOf(name, v)];
    });
  }
  async function onScan(code: string) {
    const r = await run((x) => x.catalog.findByBarcode(code));
    if (!r.ok || !r.value || r.value.product.archived) { setScanMsg(tr("بارکد {code} پیدا نشد", { code: fmt.digits(code) })); return; }
    setScanMsg("");
    addVariant(r.value.product.name, r.value.variant);
    setScan(false);
  }
  async function save(confirmOversell: boolean) {
    setTried(true);
    if (!customerId || reason) return;
    setSaving(true);
    setSaveError("");
    const payload = { customerId, source, lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount })), invoiceDiscount: invDisc, deliveryFee: fee ?? 0, notes, confirmOversell };
    const r = editing
      ? await run(async (x) => { await x.orders.updateOrder(editing.number, payload); return editing.number; })
      : await run((x) => x.orders.createOrder(payload));
    setSaving(false);
    if (r.ok) { if (editing) toast(tr("تغییرات ذخیره شد")); setSaved(r.value); return; }
    if (isDomainError(r.error, "insufficient_stock")) setShortages((r.error.details.shortages as Shortage[]) ?? []);
    else setSaveError(errorText(r.error));
  }
  const paidAny = editing ? editing.totals.paid > 0 : false;

  async function doCancel() {
    if (!editing) return;
    setCancelling(true);
    setCancelError("");
    const r = await run((x) => x.orders.cancelOrder(editing.number, cancelReason, paidAny ? refundTo : null, refundMethod));
    setCancelling(false);
    if (r.ok) { setCancelOpen(false); toast(tr("سفارش {number} لغو شد", { number: fmt.id(editing.number) })); router.push(`/orders/view/?n=${editing.number}`); }
    else setCancelError(errorText(r.error));
  }

  if (editing && editing.status !== "new") {
    return (
      <Screen header={<WorkHeader title={tr("ویرایش سفارش {number}", { number: fmt.id(editing.number) })} closeHref={`/orders/view/?n=${editing.number}`} />}>
        <div className="p-4"><Notice tone="warn">{tr("فقط سفارش‌های جدید قابل ویرایش‌اند.")}</Notice></div>
      </Screen>
    );
  }

  const title = editing ? tr("ویرایش سفارش {number}", { number: fmt.id(editing.number) }) : tr("سفارش جدید");
  const debt = debtQ.data ?? 0;
  return (
    <Screen
      header={<WorkHeader title={title} closeHref={editing ? `/orders/view/?n=${editing.number}` : "/orders"} />}
      bar={
        <div className="space-y-2">
          <div className="flex items-center justify-between"><span className="text-sm font-semibold text-muted">{tr("جمع کل")}</span><span className="text-base font-semibold"><Money v={total} /></span></div>
          <Button full size="lg" loading={saving} disabled={!!reason} onClick={() => void save(allowNeg)}>{editing ? tr("ذخیرهٔ تغییرات") : tr("ثبت سفارش و رزرو موجودی")}</Button>
          {reason ? <p className="text-center text-sm font-normal text-muted" role="status">{reason}</p> : null}
        </div>
      }
      barHeight="12rem"
    >
      {saveError ? <div className="px-4 pt-3"><Notice tone="danger">{saveError}</Notice></div> : null}

      <Section title={tr("مشتری")}>
        <button type="button" onClick={() => setPickCustomer(true)}
          className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-panel px-4 py-2 text-start hover:bg-soft ${customerError ? "border-2 border-danger" : "border-line"}`}>
          <Icon name="user" className="text-muted" />
          {customer ? (
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{customer.name}</span>
              <span className="block text-sm text-muted">{customer.phone ? <bdi dir="ltr">{fmt.digits(customer.phone)}</bdi> : tr("بدون شماره")}{debt > 0 ? <><Sep />{tr("بدهی فعلی:")} <Money v={debt} /></> : null}</span>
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

      <CustomerPicker open={pickCustomer} onClose={() => setPickCustomer(false)} onPick={(c) => setPicked(c)} />
      <VariantPicker open={pickVariant} onClose={() => setPickVariant(false)} onPick={(p: ProductRow, v) => addVariant(p.name, v)} />
      <Sheet open={scan} onClose={() => { setScan(false); setScanMsg(""); }} title={tr("اسکن بارکد")}>
        <div className="space-y-3 pt-2">
          <Scanner onScan={(c) => void onScan(c)} onManual={() => { setScan(false); setPickVariant(true); }} />
          {scanMsg ? <Notice tone="warn">{scanMsg}</Notice> : null}
        </div>
      </Sheet>
      {discOpen ? <DiscountEditor open onClose={() => setDiscOpen(false)} title={tr("تخفیف فاکتور")} base={subtotal - lineDisc} current={invDisc} onApply={setInvDisc} /> : null}

      <Sheet open={shortages !== null} onClose={() => setShortages(null)} title={tr("موجودی کافی نیست")}
        footer={<div className="flex gap-2">
          <Button full size="lg" onClick={() => { setShortages(null); setAllowNeg(true); void save(true); }}>{tr("ادامه با موجودی منفی")}</Button>
          <Button variant="secondary" size="lg" onClick={() => setShortages(null)}>{tr("بازگشت")}</Button>
        </div>}>
        <ul className="space-y-2 pt-2">
          {(shortages ?? []).map((s) => {
            const l = lines.find((x) => x.variantId === s.variantId);
            return (
              <li key={s.variantId} className="rounded-lg border border-line bg-surface p-3 text-sm">
                <p className="font-semibold">{l?.productName}</p>
                <p className="text-muted"><bdi>{fmt.id(l?.size ?? "")}</bdi><Sep />{l?.color}</p>
                <p className="font-semibold text-warn">{tr("درخواست {r}، موجود {a}", { r: fmt.id(s.requested), a: fmt.id(Math.max(s.available, 0)) })}</p>
              </li>
            );
          })}
        </ul>
        <p className="py-2 text-sm text-muted">{tr("اگر ادامه دهید موجودی این کالاها منفی می‌شود.")}</p>
      </Sheet>

      <Sheet open={saved !== null} onClose={() => setSaved(null)} title={editing ? tr("تغییرات ذخیره شد") : tr("سفارش {saved} ثبت شد", { saved: fmt.id(saved ?? 0) })}
        footer={
          <div className="flex flex-col gap-2">
            <Button href={`/orders/view/?n=${saved}&sheet=payment`} size="lg">{tr("ثبت پرداخت برای سفارش {saved}", { saved: fmt.id(saved ?? 0) })}</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button href={`/orders/invoice/?n=${saved}`} variant="secondary">{tr("ارسال فاکتور {saved}", { saved: fmt.id(saved ?? 0) })}</Button>
              <Button href="/orders" variant="secondary">{tr("بازگشت به سفارش‌ها")}</Button>
            </div>
          </div>
        }>
        <p className="py-3 text-base">{editing ? tr("تغییرات سفارش ذخیره شد.") : tr("موجودی کالاهای این سفارش رزرو شد.")}</p>
      </Sheet>

      <Sheet open={cancelOpen} onClose={() => setCancelOpen(false)} tone="danger" title={tr("لغو سفارش {number}؟", { number: fmt.id(editing?.number ?? 0) })}
        footer={
          <div className="flex gap-2">
            <Button variant="danger" full loading={cancelling} disabled={!cancelReason.trim()} onClick={() => void doCancel()}>{tr("لغو سفارش {number}", { number: fmt.id(editing?.number ?? 0) })}</Button>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>{tr("انصراف")}</Button>
          </div>
        }>
        <div className="space-y-3 pt-2">
          <p className="text-sm text-muted">{tr("موجودی رزروشده آزاد می‌شود. لغو قابل بازگشت نیست.")}</p>
          <TextField label={tr("دلیل لغو")} value={cancelReason} onChange={setCancelReason} />
          {paidAny ? (
            <div className="space-y-2" role="radiogroup" aria-label={tr("پرداخت‌های ثبت‌شده")}>
              <p className="text-sm font-semibold">{tr("این سفارش پرداخت دارد؛ با آن چه شود؟")}</p>
              <div className="flex flex-wrap gap-2">
                <Chip selected={refundTo === "refund"} onClick={() => setRefundTo("refund")}>{tr("بازپرداخت به مشتری")}</Chip>
                <Chip selected={refundTo === "credit"} onClick={() => setRefundTo("credit")}>{tr("اعتبار مشتری")}</Chip>
              </div>
              {refundTo === "refund" ? (
                <div role="radiogroup" aria-label={tr("روش بازپرداخت")} className="flex flex-wrap gap-2">
                  {(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={refundMethod === m} onClick={() => setRefundMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}
                </div>
              ) : null}
            </div>
          ) : null}
          {cancelError ? <Notice tone="danger">{cancelError}</Notice> : null}
        </div>
      </Sheet>
    </Screen>
  );
}
