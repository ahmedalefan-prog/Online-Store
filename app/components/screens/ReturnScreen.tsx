"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { VariantPicker } from "@/components/Pickers";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Chip, Empty, KV, Money, Notice, Panel, Section, Segmented, Stepper, Switch, TextField, Thumb, Sep } from "@/components/ui";
import { findVariant } from "@/lib/data/products";
import { useActions, useData } from "@/lib/data/store";
import { DAY } from "@/lib/fixtures/shop";
import { TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method, Order, OrderLine } from "@/lib/types";

export function ReturnScreen({ number }: { number: number }) {
  const { fmt } = useSession();
  const { orders } = useData();
  const order = orders.find((o) => o.number === number);
  if (!order) return <Screen header={<DetailHeader title="مرجوعی" backHref="/orders" />}><Empty text="این سفارش پیدا نشد" action={<Button href="/orders">بازگشت به سفارش‌ها</Button>} /></Screen>;
  if (order.status !== "delivered") {
    return (
      <Screen header={<DetailHeader title={`مرجوعی سفارش ${fmt.id(number)}`} backHref={`/orders/${number}`} />}>
        <div className="space-y-3 p-4">
          <Notice tone="warn">سفارش هنوز تحویل نشده؛ برای تغییر آن از ویرایش یا لغو استفاده کنید.</Notice>
          <div className="flex gap-2"><Button href={`/orders/${number}/edit`} variant="secondary">ویرایش سفارش</Button><Button href={`/orders/${number}`}>بازگشت به سفارش</Button></div>
        </div>
      </Screen>
    );
  }
  return <Form key={number} order={order} />;
}

function Form({ order }: { order: Order }) {
  const { t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const router = useRouter();
  const data = useData();
  const actions = useActions();
  const [mode, setMode] = useState<"return" | "exchange">(q.get("mode") === "exchange" ? "exchange" : "return");
  const initial = order.lines.map((l, i) => (i === 0 && l.qty - (l.returnedQty ?? 0) > 0 ? (state === "qty-exceeded" ? l.qty - (l.returnedQty ?? 0) + 1 : 1) : 0));
  const [qty, setQty] = useState<number[]>(initial);
  const [restock, setRestock] = useState<boolean[]>(order.lines.map(() => true));
  const [method, setMethod] = useState<Method | "credit">("cash");
  const [reason, setReason] = useState("");
  const [repl, setRepl] = useState<OrderLine[]>(() => {
    if (q.get("mode") !== "exchange") return [];
    const p = data.products.find((x) => x.id === "p-018")!;
    return [{ variantId: p.variants[0].id, qty: 1, unitPrice: p.price, discount: 0 }];
  });
  const [pick, setPick] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const afterLine = order.lines.reduce((s, l) => s + l.qty * l.unitPrice - l.discount, 0);
  const invoiceFactor = afterLine > 0 ? 1 - order.invoiceDiscount / afterLine : 1;
  const unitRefund = (l: OrderLine) => Math.round(((l.qty * l.unitPrice - l.discount) / l.qty) * invoiceFactor);
  const max = order.lines.map((l) => l.qty - (l.returnedQty ?? 0));
  const exceeded = qty.findIndex((v, i) => v > max[i]);
  const refund = order.lines.reduce((s, l, i) => s + unitRefund(l) * qty[i], 0);
  const replTotal = repl.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const diff = mode === "exchange" ? replTotal - refund : 0;
  const selected = qty.some((v) => v > 0);
  const cashWarn = state === "cash-warning" || (mode === "return" && method === "cash" && refund > DAY.expectedCash);

  const blocked = !selected ? "حداقل یک کالا را برای برگشت انتخاب کنید" : exceeded >= 0 ? `حداکثر ${fmt.id(max[exceeded])} عدد قابل برگشت است` : mode === "exchange" && repl.length === 0 ? "کالای جایگزین را اضافه کنید" : "";
  const label = mode === "return"
    ? `ثبت مرجوعی ${fmt.money(refund)}`
    : diff > 0 ? `ثبت تعویض و دریافت ${fmt.money(diff)}` : diff < 0 ? `ثبت تعویض و بازپرداخت ${fmt.money(-diff)}` : "ثبت تعویض بدون اختلاف";

  function submit() {
    const lines = order.lines.map((l, i) => ({ variantId: l.variantId, qty: qty[i], refund: unitRefund(l) * qty[i], restock: restock[i] })).filter((l) => l.qty > 0);
    const rec = { date: TODAY, kind: mode, lines, refundMethod: mode === "return" ? method : ("cash" as Method), amount: refund };
    const diffPay = mode === "exchange" && diff !== 0
      ? { id: `pay-${order.number}-x${order.returns.length + 1}`, date: TODAY, method: "cash" as Method, amount: Math.abs(diff), refund: diff < 0, note: "اختلاف تعویض" }
      : null;
    actions.recordReturn(order.number, rec, mode === "exchange" ? repl : [], diffPay);
    toast(mode === "return" ? `مرجوعی سفارش ${fmt.id(order.number)} ثبت شد` : `تعویض سفارش ${fmt.id(order.number)} ثبت شد`);
    router.push(`/orders/${order.number}`);
  }

  return (
    <Screen header={<DetailHeader title={`مرجوعی / تعویض ${fmt.id(order.number)}`} backHref={`/orders/${order.number}`} />}
      bar={<div className="space-y-1">
        {mode === "exchange" ? <KV k={diff >= 0 ? "باید پرداخت شود" : "باید بازپرداخت شود"} v={<Money v={Math.abs(diff)} />} strong /> : null}
        <Button full size="lg" disabled={!!blocked} onClick={() => setConfirm(true)}>{label}</Button>
        {blocked ? <p className="text-center text-sm font-medium text-danger" role="status">{blocked}</p> : null}
      </div>} barHeight={mode === "exchange" ? "10.5rem" : "8.5rem"}>
      <Section><Segmented label="نوع عملیات" value={mode} onChange={setMode} options={[{ value: "return", label: "مرجوعی" }, { value: "exchange", label: "تعویض" }]} /></Section>

      <Section title="کالاهای این سفارش">
        <ul className="space-y-2">
          {order.lines.map((l, i) => {
            const f = findVariant(data.products, l.variantId);
            const over = qty[i] > max[i];
            return (
              <li key={`${l.variantId}-${i}`} className={`rounded-xl border bg-panel p-3 ${over ? "border-2 border-danger" : "border-line"}`}>
                <div className="flex items-start gap-3">
                  <Thumb name={f?.product.name ?? "؟"} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{f?.product.name}</p>
                    <p className="text-sm text-muted"><bdi>{fmt.id(f?.variant.size ?? "")}</bdi><Sep />{f?.variant.color}</p>
                    <p className="text-sm">قابل برگشت: <bdi>{fmt.id(max[i])}</bdi><Sep />بازپرداخت هر عدد <Money v={unitRefund(l)} /></p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Stepper label={`تعداد برگشت ${f?.product.name ?? ""}`} value={qty[i]} max={Math.max(max[i], qty[i])} onChange={(v) => setQty(qty.map((x, k) => (k === i ? v : x)))} />
                  {qty[i] > 0 ? <span className="font-bold"><Money v={unitRefund(l) * qty[i]} /></span> : null}
                </div>
                {over ? <p className="mt-1 flex items-center gap-1 text-sm font-medium text-danger" role="alert"><Icon name="alert" size={16} />حداکثر <bdi>{fmt.id(max[i])}</bdi> عدد قابل برگشت است</p> : null}
                {qty[i] > 0 ? <Switch checked={restock[i]} onChange={(v) => setRestock(restock.map((x, k) => (k === i ? v : x)))} label={restock[i] ? "برگشت به موجودی" : "معیوب / خراب (به موجودی برنمی‌گردد)"} /> : null}
              </li>
            );
          })}
        </ul>
      </Section>

      {mode === "return" ? (
        <Section title="روش بازپرداخت">
          <div role="radiogroup" aria-label="روش بازپرداخت" className="flex flex-wrap gap-2">
            {(["cash", "card", "transfer", "credit"] as const).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}
          </div>
          {cashWarn ? <div className="mt-2"><Notice tone="warn">مبلغ بازپرداخت از نقد مورد انتظار کشو بیشتر است. این فقط یک هشدار است و مانع ثبت نمی‌شود.</Notice></div> : null}
        </Section>
      ) : (
        <Section title="کالای جایگزین" action={<Button size="sm" icon="plus" onClick={() => setPick(true)}>افزودن کالای جایگزین</Button>}>
          {repl.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-6 text-center text-muted">هنوز کالای جایگزین اضافه نشده</p> : (
            <ul className="space-y-2">
              {repl.map((l, i) => {
                const f = findVariant(data.products, l.variantId);
                return (
                  <li key={l.variantId} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
                    <Thumb name={f?.product.name ?? "؟"} />
                    <div className="min-w-0 flex-1"><p className="font-bold">{f?.product.name}</p><p className="text-sm text-muted"><bdi>{fmt.id(f?.variant.size ?? "")}</bdi><Sep />{f?.variant.color}<Sep /><Money v={l.unitPrice} /></p></div>
                    <Stepper label="تعداد جایگزین" value={l.qty} min={1} onChange={(v) => setRepl(repl.map((x, k) => (k === i ? { ...x, qty: v } : x)))} />
                    <button type="button" aria-label="حذف کالای جایگزین" onClick={() => setRepl(repl.filter((_, k) => k !== i))} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button>
                  </li>
                );
              })}
            </ul>
          )}
          <Panel className="mt-3 p-3">
            <KV k="ارزش کالاهای برگشتی" v={<Money v={refund} />} />
            <KV k="ارزش کالاهای جایگزین" v={<Money v={replTotal} />} />
            <div className="border-t border-line pt-1"><KV strong k={diff >= 0 ? "باید پرداخت شود" : "باید بازپرداخت شود"} v={<Money v={Math.abs(diff)} />} /></div>
          </Panel>
        </Section>
      )}
      <Section><TextField label="دلیل (اختیاری)" value={reason} onChange={setReason} /></Section>

      <VariantPicker open={pick} onClose={() => setPick(false)} title="کالای جایگزین" onPick={(p, v) => setRepl((r) => (r.some((x) => x.variantId === v.id) ? r : [...r, { variantId: v.id, qty: 1, unitPrice: v.priceOverride ?? p.price, discount: 0 }]))} />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={mode === "return" ? `ثبت مرجوعی سفارش ${fmt.id(order.number)}؟` : `ثبت تعویض سفارش ${fmt.id(order.number)}؟`}
        footer={<div className="flex gap-2"><Button full size="lg" onClick={submit}>{label}</Button><Button variant="secondary" size="lg" onClick={() => setConfirm(false)}>انصراف</Button></div>}>
        <p className="py-3">{mode === "return" ? <>مبلغ <Money v={refund} /> {method === "credit" ? "به اعتبار مشتری اضافه می‌شود." : `با روش «${t(`m.${method}` as Key)}» بازپرداخت می‌شود.`}</> : <>اختلاف <Money v={Math.abs(diff)} /> {diff >= 0 ? "از مشتری دریافت می‌شود." : "به مشتری بازپرداخت می‌شود."}</>} این کار برگشت‌پذیر نیست.</p>
      </Sheet>
    </Screen>
  );
}
