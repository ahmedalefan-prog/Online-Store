"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { VariantPicker } from "@/components/Pickers";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Button, Chip, Empty, KV, Money, Notice, Panel, Section, Segmented, Stepper, Switch, TextField, Thumb, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { OrderView } from "@/lib/db/repositories/orders";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method } from "@/lib/types";

type Repl = { variantId: string; productName: string; size: string; color: string; qty: number; unitPrice: number };

export function ReturnScreen({ number }: { number: number }) {
  const { tr, fmt } = useSession();
  const q = useQuery(async (r) => ({ order: await r.orders.getOrder(number), expected: (await r.reports.previewClose()).expectedCash }), [number]);
  return (
    <QueryView q={q} rows={3}>
      {({ order, expected }) => {
        if (!order) return <Screen header={<DetailHeader title={tr("مرجوعی")} backHref="/orders" />}><Empty text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>;
        if (order.status !== "delivered") {
          return (
            <Screen header={<DetailHeader title={tr("مرجوعی سفارش {number}", { number: fmt.id(number) })} backHref={`/orders/view/?n=${number}`} />}>
              <div className="space-y-3 p-4">
                <Notice tone="warn">{tr("سفارش هنوز تحویل نشده؛ برای تغییر آن از ویرایش یا لغو استفاده کنید.")}</Notice>
                <div className="flex gap-2"><Button href={`/orders/edit/?n=${number}`} variant="secondary">{tr("ویرایش سفارش")}</Button><Button href={`/orders/view/?n=${number}`}>{tr("بازگشت به سفارش")}</Button></div>
              </div>
            </Screen>
          );
        }
        return <Form key={number} order={order} expected={expected} />;
      }}
    </QueryView>
  );
}

function Form({ order, expected }: { order: OrderView; expected: number }) {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const router = useRouter();
  const run = useRun();
  const errorText = useErrorText();
  const [mode, setMode] = useState<"return" | "exchange">(q.get("mode") === "exchange" ? "exchange" : "return");
  const max = order.lines.map((l) => l.qty - l.returnedQty);
  const [qty, setQty] = useState<number[]>(() => order.lines.map((_, i) => (i === order.lines.findIndex((l) => l.qty - l.returnedQty > 0) ? 1 : 0)));
  const [restock, setRestock] = useState<boolean[]>(order.lines.map(() => true));
  const [method, setMethod] = useState<Method | "credit">("cash");
  const [reason, setReason] = useState("");
  const [repl, setRepl] = useState<Repl[]>([]);
  const [payNow, setPayNow] = useState(true);
  const [pick, setPick] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");

  const sel = order.lines.map((l, i) => ({ orderLineId: l.id, qty: qty[i], restock: restock[i] })).filter((l) => l.qty > 0);
  const exceeded = qty.findIndex((v, i) => v > max[i]);
  const selected = sel.length > 0 && exceeded < 0;
  const addLines = mode === "exchange" ? repl.map((l) => ({ variantId: l.variantId, qty: l.qty })) : [];
  const prev = useQuery((r) => (selected ? r.returns.previewReturn(order.number, { lines: sel, addLines }) : Promise.resolve(null)), [selected, JSON.stringify(sel), JSON.stringify(addLines)]);
  const preview = prev.data ?? null;
  const refund = preview?.returnValue ?? 0;
  const replTotal = repl.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const toPay = mode === "exchange" ? preview?.toPay ?? 0 : 0;
  const toRefund = preview?.toRefund ?? 0;
  const diff = mode === "exchange" ? toPay - toRefund : 0;
  const cashWarn = method === "cash" && toRefund > expected;
  const unitRefund = (i: number) => (preview ? Math.round((preview.lines.find((x) => x.orderLineId === order.lines[i].id)?.refund ?? 0) / Math.max(1, qty[i])) : order.lines[i].unitPrice - Math.round(order.lines[i].discount / order.lines[i].qty));

  const blocked = !selected && exceeded < 0 ? tr("حداقل یک کالا را برای برگشت انتخاب کنید") : exceeded >= 0 ? tr("حداکثر {exceeded} عدد قابل برگشت است", { exceeded: fmt.id(max[exceeded]) }) : mode === "exchange" && repl.length === 0 ? tr("کالای جایگزین را اضافه کنید") : !preview ? tr("در حال محاسبه…") : "";
  const label = mode === "return"
    ? tr("ثبت مرجوعی {refund}", { refund: fmt.money(refund) })
    : diff > 0 ? tr("ثبت تعویض و دریافت {diff}", { diff: fmt.money(diff) }) : diff < 0 ? tr("ثبت تعویض و بازپرداخت {diff}", { diff: fmt.money(-diff) }) : tr("ثبت تعویض بدون اختلاف");

  async function submit() {
    setBusy(true);
    setServerError("");
    const r = await run((x) => x.returns.recordReturn(order.number, {
      kind: mode, lines: sel, refundMethod: toRefund > 0 ? method : "none", reason: reason.trim() || undefined,
      addLines: addLines.length ? addLines : undefined,
      payNow: mode === "exchange" && toPay > 0 && payNow && method !== "credit" ? { method, amount: toPay } : undefined,
    }));
    setBusy(false);
    if (r.ok) {
      toast(mode === "return" ? tr("مرجوعی سفارش {number} ثبت شد", { number: fmt.id(order.number) }) : tr("تعویض سفارش {number} ثبت شد", { number: fmt.id(order.number) }));
      router.push(`/orders/view/?n=${order.number}`);
    } else { setConfirm(false); setServerError(errorText(r.error)); }
  }

  return (
    <Screen header={<DetailHeader title={tr("مرجوعی / تعویض {number}", { number: fmt.id(order.number) })} backHref={`/orders/view/?n=${order.number}`} />}
      bar={<div className="space-y-1">
        {mode === "exchange" ? <KV k={diff >= 0 ? tr("باید پرداخت شود") : tr("باید بازپرداخت شود")} v={<Money v={Math.abs(diff)} />} strong /> : null}
        <Button full size="lg" disabled={!!blocked} onClick={() => setConfirm(true)}>{label}</Button>
        {blocked || serverError ? <p className="text-center text-sm font-normal text-danger" role="status">{serverError || blocked}</p> : null}
      </div>} barHeight={mode === "exchange" ? "10.5rem" : "8.5rem"}>
      <Section><Segmented label={tr("نوع عملیات")} value={mode} onChange={setMode} options={[{ value: "return", label: tr("مرجوعی") }, { value: "exchange", label: tr("تعویض") }]} /></Section>

      <Section title={tr("کالاهای این سفارش")}>
        <ul className="space-y-2">
          {order.lines.map((l, i) => {
            const over = qty[i] > max[i];
            return (
              <li key={l.id} className={`rounded-xl border bg-panel p-3 ${over ? "border-2 border-danger" : "border-line"}`}>
                <div className="flex items-start gap-3">
                  <Thumb name={l.productName} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{l.productName}</p>
                    <p className="text-sm text-muted"><bdi>{fmt.id(l.size)}</bdi><Sep />{l.color}</p>
                    <p className="text-sm">{tr("قابل برگشت:")} <bdi>{fmt.id(max[i])}</bdi><Sep />{tr("بازپرداخت هر عدد")} <Money v={unitRefund(i)} /></p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Stepper label={tr("تعداد برگشت {name}", { name: l.productName })} value={qty[i]} max={Math.max(max[i], qty[i])} onChange={(v) => setQty(qty.map((x, k) => (k === i ? v : x)))} />
                  {qty[i] > 0 ? <span className="font-semibold"><Money v={unitRefund(i) * qty[i]} /></span> : null}
                </div>
                {over ? <p className="mt-1 flex items-center gap-1 text-sm font-normal text-danger" role="alert"><Icon name="alert" size={16} />{tr("حداکثر")} <bdi>{fmt.id(max[i])}</bdi>  {tr("عدد قابل برگشت است")}</p> : null}
                {qty[i] > 0 ? <Switch checked={restock[i]} onChange={(v) => setRestock(restock.map((x, k) => (k === i ? v : x)))} label={restock[i] ? tr("برگشت به موجودی") : tr("معیوب / خراب (به موجودی برنمی‌گردد)")} /> : null}
              </li>
            );
          })}
        </ul>
      </Section>

      {mode === "return" ? (
        <Section title={tr("روش بازپرداخت")}>
          <div role="radiogroup" aria-label={tr("روش بازپرداخت")} className="flex flex-wrap gap-2">
            {(["cash", "card", "transfer", "credit"] as const).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}
          </div>
          {cashWarn ? <div className="mt-2"><Notice tone="warn">{tr("مبلغ بازپرداخت از نقد مورد انتظار کشو بیشتر است. این فقط یک هشدار است و مانع ثبت نمی‌شود.")}</Notice></div> : null}
        </Section>
      ) : (
        <Section title={tr("کالای جایگزین")} action={<Button size="sm" icon="plus" onClick={() => setPick(true)}>{tr("افزودن کالای جایگزین")}</Button>}>
          {repl.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-6 text-center text-muted">{tr("هنوز کالای جایگزین اضافه نشده")}</p> : (
            <ul className="space-y-2">
              {repl.map((l, i) => {
                return (
                  <li key={l.variantId} className="flex items-center gap-3 card p-3">
                    <Thumb name={l.productName} />
                    <div className="min-w-0 flex-1"><p className="font-semibold">{l.productName}</p><p className="text-sm text-muted"><bdi>{fmt.id(l.size)}</bdi><Sep />{l.color}<Sep /><Money v={l.unitPrice} /></p></div>
                    <Stepper label={tr("تعداد جایگزین")} value={l.qty} min={1} onChange={(v) => setRepl(repl.map((x, k) => (k === i ? { ...x, qty: v } : x)))} />
                    <button type="button" aria-label={tr("حذف کالای جایگزین")} onClick={() => setRepl(repl.filter((_, k) => k !== i))} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button>
                  </li>
                );
              })}
            </ul>
          )}
          <Panel className="mt-3 p-3">
            <KV k={tr("ارزش کالاهای برگشتی")} v={<Money v={refund} />} />
            <KV k={tr("ارزش کالاهای جایگزین")} v={<Money v={replTotal} />} />
            <div className="border-t border-line pt-1"><KV strong k={diff >= 0 ? tr("باید پرداخت شود") : tr("باید بازپرداخت شود")} v={<Money v={Math.abs(diff)} />} /></div>
          </Panel>
          {toPay > 0 ? <div className="mt-2"><Switch checked={payNow} onChange={setPayNow} label={tr("دریافت اختلاف همین حالا")} /></div> : null}
        </Section>
      )}
      <Section><TextField label={tr("دلیل (اختیاری)")} value={reason} onChange={setReason} /></Section>

      <VariantPicker open={pick} onClose={() => setPick(false)} title={tr("کالای جایگزین")} onPick={(p, v) => setRepl((r) => (r.some((x) => x.variantId === v.id) ? r : [...r, { variantId: v.id, productName: p.name, size: v.size, color: v.color, qty: 1, unitPrice: v.unitPrice }]))} />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={mode === "return" ? tr("ثبت مرجوعی سفارش {number}؟", { number: fmt.id(order.number) }) : tr("ثبت تعویض سفارش {number}؟", { number: fmt.id(order.number) })}
        footer={<div className="flex gap-2"><Button full size="lg" loading={busy} onClick={() => void submit()}>{label}</Button><Button variant="secondary" size="lg" onClick={() => setConfirm(false)}>{tr("انصراف")}</Button></div>}>
        <p className="py-3">{mode === "return" ? <>{tr("مبلغ")} <Money v={refund} /> {method === "credit" ? tr("به اعتبار مشتری اضافه می‌شود.") : tr("با روش «{Key}» بازپرداخت می‌شود.", { Key: t(`m.${method}` as Key) })}</> : <>{tr("اختلاف")} <Money v={Math.abs(diff)} /> {diff >= 0 ? tr("از مشتری دریافت می‌شود.") : tr("به مشتری بازپرداخت می‌شود.")}</>}  {tr("این کار برگشت‌پذیر نیست.")}</p>
      </Sheet>
    </Screen>
  );
}
