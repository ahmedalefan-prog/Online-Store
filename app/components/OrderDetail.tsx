"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PayTag, StatusTag, sourceKey } from "@/components/OrderBits";
import { PaymentSheet, VoidPaymentSheet } from "@/components/PaymentSheet";
import { ReminderSheet } from "@/components/ReminderSheet";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Empty, KV, Money, Notice, Panel, Section, Tag, Thumb, Sep } from "@/components/ui";
import { orderTotals, payStatus } from "@/lib/data/orders";
import { findVariant } from "@/lib/data/products";
import { useActions, useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import { diffDays, TODAY } from "@/lib/jalali";

export function OrderDetail({ number }: { number: number }) {
  const { tr, t, fmt, privacy, toast } = useSession();
  const q = useQ();
  const data = useData();
  const actions = useActions();
  const order = data.orders.find((o) => o.number === number);
  const [sheet, setSheet] = useState<"payment" | "deliver" | "reminder" | null>(q.get("sheet") === "payment" && q.get("state") !== "void" ? "payment" : q.get("state") === "deliver-confirm" ? "deliver" : null);
  const [voidId, setVoidId] = useState<string | null>(q.get("state") === "void" && q.get("sheet") === "payment" ? "pay-1042b" : null);
  const uiState = q.get("state");

  if (!order) {
    return (
      <Screen header={<DetailHeader title={tr("سفارش {number}", { number: fmt.id(number) })} backHref="/orders" />}>
        <Empty icon="search" text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} />
      </Screen>
    );
  }
  const tot = orderTotals(order);
  const customer = data.customers.find((c) => c.id === order.customerId);
  const ps = payStatus(order);
  const nextInst = order.installments.filter((i) => i.paid < i.amount).sort((a, b) => a.n - b.n)[0];
  const cancelled = order.status === "cancelled";
  const revenue = tot.subtotal - tot.lineDiscount - order.invoiceDiscount;
  const cost = order.lines.reduce((s, l) => {
    const f = findVariant(data.products, l.variantId);
    return s + (f ? f.product.avgCost * (l.qty - (l.returnedQty ?? 0)) : 0);
  }, 0);
  const returnedValue = tot.returned;

  const primary =
    cancelled ? null
    : order.status === "new" ? { label: tr("تحویل سفارش {number}", { number: fmt.id(order.number) }), onClick: () => setSheet("deliver") }
    : tot.remaining > 0 ? { label: tr("ثبت پرداخت برای سفارش {number}", { number: fmt.id(order.number) }), onClick: () => setSheet("payment") }
    : { label: tr("ارسال فاکتور {number}", { number: fmt.id(order.number) }), href: `/orders/${order.number}/invoice` };

  const bar = primary ? (
    primary.href ? <Button full size="lg" href={primary.href} icon="share">{primary.label}</Button> : <Button full size="lg" onClick={primary.onClick}>{primary.label}</Button>
  ) : undefined;

  const dueRow = nextInst ? { orderNumber: order.number, n: nextInst.n, amount: nextInst.amount - nextInst.paid, due: nextInst.due, overdue: diffDays(nextInst.due, TODAY) < 0 } : null;

  return (
    <Screen header={<DetailHeader title={t("orders.number", { n: fmt.id(order.number) })} backHref="/orders" sub={<bdi>{fmt.date(order.date)}<Sep />{fmt.weekday(order.date)}</bdi>} />} bar={bar} barHeight="6.5rem">
      <Section>
        <div className="flex flex-wrap items-center gap-2">
          <StatusTag status={order.status} /><PayTag status={ps} />
          {order.returns.length ? <Tag icon="undo">{t("st.returned")}</Tag> : null}
        </div>
        <div className="mt-3 space-y-1 text-sm">
          <p className="flex items-center gap-2"><Icon name="user" size={18} className="text-muted" />
            {customer ? <Link href={`/customers/${customer.id}`} className="inline-flex min-h-11 items-center font-bold text-accent underline">{customer.name}</Link> : <span className="text-muted">{t("c.noCustomer")}</span>}
          </p>
          <p className="flex items-center gap-2 text-muted"><Icon name="chat" size={18} />{t(sourceKey(order))}</p>
        </div>
      </Section>

      {cancelled ? (
        <Section><Notice tone="danger" icon="x">{tr("این سفارش لغو شده و فقط‌خواندنی است. دلیل:")} {order.cancelReason}</Notice></Section>
      ) : (
        <Section>
          <Panel className="p-4">
            <KV k={tr("جمع سفارش")} v={<Money v={tot.total} />} />
            <KV k={tr("پرداخت‌شده")} v={<Money v={tot.paid} />} />
            <div className="mt-1 border-t border-line pt-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-bold">{tr("باقی‌مانده")}</span>
                <span className={tot.remaining > 0 ? "text-2xl font-bold text-warn" : "text-lg font-bold"}><Money v={tot.remaining} /></span>
              </div>
            </div>
            {order.installments.length > 0 && nextInst ? (
              <p className="mt-2 flex items-start gap-1 text-sm text-muted"><Icon name="calendar" size={18} className="mt-0.5" />
                {fmt.id(order.installments.length)}  {tr("قسط")}<Sep />{tr("قسط بعدی")} <bdi>{fmt.date(nextInst.due)}</bdi><Sep /><Money v={nextInst.amount - nextInst.paid} />
              </p>
            ) : null}
          </Panel>
        </Section>
      )}

      {!cancelled ? (
        <Section title={tr("عملیات")}>
          <div className="grid grid-cols-2 gap-2">
            {order.status === "new" && tot.remaining > 0 ? <Button variant="secondary" icon="wallet" onClick={() => setSheet("payment")}>{tr("ثبت پرداخت")}</Button> : null}
            {order.status === "delivered" && tot.remaining > 0 ? <Button variant="secondary" icon="wallet" onClick={() => setSheet("payment")}>{tr("ثبت پرداخت")}</Button> : null}
            <Button variant="secondary" icon="share" href={`/orders/${order.number}/invoice`}>{tr("ارسال فاکتور")}</Button>
            {order.status === "delivered" && tot.remaining > 0 && order.installments.length === 0 ? <Button variant="secondary" icon="calendar" href={`/orders/${order.number}/installments`}>{tr("ایجاد خطهٔ اقساط")}</Button> : null}
            {order.installments.length > 0 ? <Button variant="secondary" icon="calendar" href={`/orders/${order.number}/installments`}>{tr("اقساط")}</Button> : null}
            {order.status === "new" ? <Button variant="secondary" icon="edit" href={`/orders/${order.number}/edit`}>{tr("ویرایش")}</Button> : null}
            {order.status === "delivered" ? <Button variant="secondary" icon="undo" href={`/orders/${order.number}/return`}>{tr("مرجوعی / تعویض")}</Button> : null}
            {tot.remaining > 0 && customer?.phone && dueRow ? <Button variant="secondary" icon="chat" onClick={() => setSheet("reminder")}>{tr("یادآوری واتساپ")}</Button> : null}
            {order.status === "new" ? <Button variant="danger" icon="trash" href={`/orders/${order.number}/edit`}>{tr("لغو سفارش")}</Button> : null}
          </div>
        </Section>
      ) : null}

      <Section title={tr("کالاها")}>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {order.lines.map((l, i) => {
            const f = findVariant(data.products, l.variantId);
            return (
              <li key={`${l.variantId}-${i}`} className="flex items-start gap-3 p-3">
                <Thumb name={f?.product.name ?? tr("؟")} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{f?.product.name}</p>
                  <p className="text-sm text-muted"><bdi>{fmt.id(f?.variant.size ?? "")}</bdi><Sep />{f?.variant.color}</p>
                  <p className="text-sm"><bdi>{fmt.id(l.qty)}</bdi> × <Money v={l.unitPrice} />{l.discount > 0 ? <><Sep />{tr("تخفیف")} <Money v={l.discount} /></> : null}</p>
                  {l.returnedQty ? <p className="text-sm font-bold text-warn"><bdi>{fmt.id(l.returnedQty)}</bdi>  {tr("مرجوع شد")}</p> : null}
                  {!privacy && f ? <p className="text-xs text-muted">{tr("بهای تمام‌شده:")} <Money v={f.product.avgCost * l.qty} /><Sep />{tr("حاشیه:")} <Money v={l.qty * l.unitPrice - l.discount - f.product.avgCost * l.qty} /></p> : null}
                </div>
                <span className="font-bold"><Money v={l.qty * l.unitPrice - l.discount} /></span>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title={tr("پرداخت‌ها")}>
        {order.payments.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-5 text-center text-muted">{tr("هنوز پرداختی ثبت نشده")}</p> : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {order.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                <div className={`min-w-0 flex-1 ${p.void ? "line-through text-muted" : ""}`}>
                  <p className="font-bold"><Money v={p.amount} />{p.refund ? tr(" (بازپرداخت)") : ""}</p>
                  <p className="text-sm text-muted"><bdi>{fmt.date(p.date)}</bdi><Sep />{t(`m.${p.method}` as Key)}{p.ref ? <><Sep />{tr("پیگیری")} <bdi dir="ltr">{fmt.digits(p.ref)}</bdi></> : null}{p.note ? `<Sep />${p.note}` : ""}</p>
                  {p.void ? <p className="text-sm font-medium text-danger no-underline">{tr("باطل شد:")} {p.void.reason}</p> : null}
                </div>
                {!p.void && !p.refund && !cancelled ? <Button size="sm" variant="ghost" onClick={() => setVoidId(p.id)}>{tr("ابطال {p}", { p: fmt.dayMonth(p.date) })}</Button> : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={tr("جمع‌بندی")}>
        <Panel className="p-4">
          <KV k={tr("جمع کالاها")} v={<Money v={tot.subtotal} />} />
          {tot.lineDiscount > 0 ? <KV k={tr("تخفیف کالاها")} v={<Money v={-tot.lineDiscount} />} /> : null}
          {order.invoiceDiscount > 0 ? <KV k={tr("تخفیف فاکتور")} v={<Money v={-order.invoiceDiscount} />} /> : null}
          {order.deliveryFee > 0 ? <KV k={tr("هزینهٔ ارسال")} v={<Money v={order.deliveryFee} />} /> : null}
          {returnedValue > 0 ? <KV k={tr("مرجوعی")} v={<Money v={-returnedValue} />} /> : null}
          <div className="mt-1 border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={tot.total} />} /></div>
          {!privacy ? (
            <div className="mt-1 space-y-0 border-t border-dashed border-line pt-2">
              <KV k={tr("بهای تمام‌شده")} v={<Money v={cost} />} />
              <KV k={tr("سود ناخالص")} v={<Money v={revenue - returnedValue - cost} />} />
            </div>
          ) : null}
        </Panel>
      </Section>

      <Section title={tr("یادداشت و سابقه")}>
        {order.notes ? <p className="mb-2 rounded-lg bg-panel p-3 text-sm">{order.notes}</p> : null}
        <ol className="space-y-1 text-sm text-muted">
          <li className="flex items-center gap-2"><Icon name="check" size={16} />{tr("ثبت")}<Sep /><bdi>{fmt.date(order.date)}</bdi></li>
          {order.deliveredAt ? <li className="flex items-center gap-2"><Icon name="check" size={16} />{tr("تحویل")}<Sep /><bdi>{fmt.date(order.deliveredAt)}</bdi></li> : null}
          {order.returns.map((r, i) => <li key={i} className="flex items-center gap-2"><Icon name="undo" size={16} />{tr("مرجوعی")}<Sep /><bdi>{fmt.date(r.date)}</bdi></li>)}
          {cancelled ? <li className="flex items-center gap-2"><Icon name="x" size={16} />{tr("لغو")}<Sep />{order.cancelReason}</li> : null}
        </ol>
      </Section>

      {sheet === "payment" ? <PaymentSheet order={order} onClose={() => setSheet(null)} uiState={q.get("sheet") === "payment" ? uiState : null} /> : null}
      {voidId ? <VoidPaymentSheet order={order} paymentId={voidId} onClose={() => setVoidId(null)} /> : null}
      {sheet === "reminder" && customer && dueRow ? <ReminderSheet customer={customer} row={dueRow} onClose={() => setSheet(null)} /> : null}
      <Sheet open={sheet === "deliver"} onClose={() => setSheet(null)} title={tr("تحویل سفارش {number}؟", { number: fmt.id(order.number) })}
        footer={<div className="flex gap-2">
          <Button full size="lg" onClick={() => { actions.deliverOrder(order.number); setSheet(null); toast(tr("سفارش {number} تحویل شد و فروش امروز ثبت شد", { number: fmt.id(order.number) })); }}>{tr("ثبت تحویل سفارش {number}", { number: fmt.id(order.number) })}</Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet(null)}>{tr("انصراف")}</Button>
        </div>}>
        <p className="py-3">{fmt.id(order.lines.reduce((s, l) => s + l.qty, 0))}  {tr("کالا از موجودی کسر می‌شود و فروش امروز ثبت می‌شود. این کار برگشت‌پذیر نیست.")}</p>
      </Sheet>
    </Screen>
  );
}
