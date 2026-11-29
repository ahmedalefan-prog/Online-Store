"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PayTag, StatusTag, sourceKey } from "@/components/OrderBits";
import { PaymentSheet, VoidPaymentSheet } from "@/components/PaymentSheet";
import { ReminderSheet } from "@/components/ReminderSheet";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Badge, BigFigure, BigMoney, Button, Empty, InfoCard, KV, Money, Notice, Section, StripCard, Tag, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { OrderView } from "@/lib/db/repositories/orders";
import { diffDaysIso, tehranDate } from "@/lib/domain/dates";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";

export function OrderDetail({ number }: { number: number }) {
  const { tr, fmt } = useSession();
  const res = useQuery(async (r) => {
    const order = await r.orders.getOrder(number);
    const customer = order?.customerId ? await r.parties.getCustomer(order.customerId) : null;
    return { order, customer };
  }, [number]);
  return (
    <QueryView q={res} rows={4} skeleton={<div className="space-y-3 pt-3"><div className="h-40 animate-pulse rounded-lg bg-soft" role="status" aria-busy="true" aria-label={tr("در حال بارگذاری")} /></div>}>
      {({ order, customer }) => order ? <Body order={order} customer={customer} /> : (
        <Screen header={<DetailHeader title={tr("سفارش {number}", { number: fmt.id(number) })} backHref="/orders" />}>
          <Empty icon="search" text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} />
        </Screen>
      )}
    </QueryView>
  );
}

type Cust = NonNullable<Awaited<ReturnType<import("@/lib/data/provider").Repo["parties"]["getCustomer"]>>>;
function Body({ order, customer }: { order: OrderView; customer: Cust | null }) {
  const { tr, t, fmt, privacy, toast } = useSession();
  const q = useQ();
  const run = useRun();
  const errorText = useErrorText();
  const [sheet, setSheet] = useState<"payment" | "deliver" | "reminder" | null>(q.get("sheet") === "payment" ? "payment" : null);
  const [voidId, setVoidId] = useState<string | null>(null);
  const [delivering, setDelivering] = useState(false);
  const [deliverError, setDeliverError] = useState("");
  const tot = order.totals;
  const paidPct = tot.total > 0 ? Math.max(0, Math.min(100, Math.round((tot.paid / tot.total) * 100))) : 0;
  const ps = order.payStatus;
  const nextInst = order.installments.filter((i) => i.paid < i.amount)[0];
  const cancelled = order.status === "cancelled";
  const revenue = tot.subtotal - tot.lineDiscount - order.invoiceDiscount;
  const cost = order.lines.reduce((s, l) => s + (l.unitCost ?? 0) * (l.qty - l.returnedQty), 0);
  const costKnown = order.status === "delivered";
  const returnedValue = tot.returned;
  const today = tehranDate(new Date());

  const primary =
    cancelled ? null
    : order.status === "new" ? { label: tr("تحویل سفارش {number}", { number: fmt.id(order.number) }), onClick: () => setSheet("deliver") }
    : tot.remaining > 0 ? { label: tr("ثبت پرداخت برای سفارش {number}", { number: fmt.id(order.number) }), onClick: () => setSheet("payment") }
    : { label: tr("ارسال فاکتور {number}", { number: fmt.id(order.number) }), href: `/orders/invoice/?n=${order.number}` };

  const bar = primary ? (
    primary.href ? <Button full size="lg" href={primary.href} icon="share">{primary.label}</Button> : <Button full size="lg" onClick={primary.onClick}>{primary.label}</Button>
  ) : undefined;

  const dueRow = nextInst ? { orderNumber: order.number, n: nextInst.n, amount: nextInst.amount - nextInst.paid, due: nextInst.due, overdue: diffDaysIso(nextInst.due, today) < 0, installmentId: nextInst.id } : null;

  return (
    <Screen header={<DetailHeader title={t("orders.number", { n: fmt.id(order.number) })} backHref="/orders" sub={<bdi>{fmt.dateI(order.date)}<Sep />{fmt.weekdayI(order.date)}</bdi>} />} bar={bar} barHeight="6.5rem">
      {cancelled ? (
        <Section><Notice tone="danger" icon="x">{tr("این سفارش لغو شده و فقط‌خواندنی است. دلیل:")} {order.cancelReason}</Notice></Section>
      ) : (
        <div className="px-4 pt-3">
          <StripCard strip={tot.remaining > 0 ? "orange" : "green"} pad="px-4 pt-3.5 pb-4 text-center">
            <BigFigure caption={tot.remaining > 0 ? tr("باقی‌مانده برای پرداخت") : tr("جمع سفارش")}><BigMoney v={tot.remaining > 0 ? tot.remaining : tot.total} /></BigFigure>
            <div className="mt-1.5 flex justify-center"><PayTag status={ps} /></div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={tr("{p}٪ از جمع سفارش پرداخت شده", { p: fmt.id(paidPct) })}>
              <div className="h-full rounded-full bg-green-line" style={{ width: `${paidPct}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-muted">
              <span className="font-semibold text-green-text">{tr("پرداخت‌شده")} <Money v={tot.paid} /></span>
              <span>{tr("از")} <Money v={tot.total} /></span>
            </div>
            {order.installments.length > 0 && nextInst ? (
              <p className="mt-2 flex items-start justify-center gap-1 text-start text-xs text-muted"><Icon name="calendar" size={16} className="mt-0.5" />
                <span>{fmt.id(order.installments.length)}  {tr("قسط")}<Sep />{tr("قسط بعدی")} <bdi>{fmt.dateI(nextInst.due)}</bdi><Sep /><Money v={nextInst.amount - nextInst.paid} /></span>
              </p>
            ) : null}
          </StripCard>
        </div>
      )}

      {!cancelled ? (
        <Section>
          <div className="grid grid-cols-2 gap-3">
            {order.status === "new" && tot.remaining > 0 ? <Button variant="secondary" icon="wallet" onClick={() => setSheet("payment")}>{tr("ثبت پرداخت")}</Button> : null}
            {order.status === "delivered" && tot.remaining > 0 ? <Button variant="secondary" icon="wallet" onClick={() => setSheet("payment")}>{tr("ثبت پرداخت")}</Button> : null}
            <Button variant="secondary" icon="share" href={`/orders/invoice/?n=${order.number}`}>{tr("ارسال فاکتور")}</Button>
            {order.status === "delivered" && tot.remaining > 0 && order.installments.length === 0 ? <Button variant="secondary" icon="calendar" href={`/orders/installments/?n=${order.number}`}>{tr("ایجاد خطهٔ اقساط")}</Button> : null}
            {order.installments.length > 0 ? <Button variant="secondary" icon="calendar" href={`/orders/installments/?n=${order.number}`}>{tr("اقساط")}</Button> : null}
            {order.status === "new" ? <Button variant="secondary" icon="edit" href={`/orders/edit/?n=${order.number}`}>{tr("ویرایش")}</Button> : null}
            {order.status === "delivered" ? <Button variant="secondary" icon="undo" href={`/orders/return/?n=${order.number}`}>{tr("مرجوعی / تعویض")}</Button> : null}
            {tot.remaining > 0 && customer?.phone && dueRow ? <Button variant="secondary" icon="chat" onClick={() => setSheet("reminder")}>{tr("یادآوری واتساپ")}</Button> : null}
            {order.status === "new" ? <Button variant="danger" icon="trash" href={`/orders/edit/?n=${order.number}`}>{tr("لغو سفارش")}</Button> : null}
          </div>
        </Section>
      ) : null}

      <div className="space-y-3 px-4 py-1">
        <InfoCard title={tr("مشخصات")}>
          <KV k={tr("وضعیت تحویل")} v={<StatusTag status={order.status} />} />
          {ps ? <KV k={tr("وضعیت پرداخت")} v={<PayTag status={ps} />} /> : null}
          <KV k={tr("مشتری")} v={customer ? <Link href={`/customers/view/?id=${customer.id}`} className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{customer.name}</Link> : <span className="font-normal text-muted">{t("c.noCustomer")}</span>} />
          <KV k={tr("منبع سفارش")} v={<span className="inline-flex items-center gap-1.5"><Icon name="chat" size={16} className="text-muted" />{t(sourceKey(order))}</span>} />
          {order.returns.length ? <KV k={tr("مرجوعی")} v={<Tag icon="undo">{t("st.returned")}</Tag>} /> : null}
        </InfoCard>

        <InfoCard title={tr("کالاها")} meta={t("c.items", { n: fmt.id(order.lines.reduce((n, l) => n + l.qty, 0)) })} flush>
          {order.lines.map((l) => {
            return (
              <div key={l.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{l.productName}</p>
                  <p className="text-xs text-muted"><bdi>{fmt.id(l.size)}</bdi><Sep />{l.color}</p>
                  {l.discount > 0 ? <p className="text-xs text-muted">{tr("تخفیف")} <Money v={l.discount} /></p> : null}
                  {l.returnedQty > 0 ? <p className="text-xs font-semibold text-orange-text"><bdi>{fmt.id(l.returnedQty)}</bdi>  {tr("مرجوع شد")}</p> : null}
                  {!privacy && l.unitCost !== null ? <p className="text-xs text-muted">{tr("بهای تمام‌شده:")} <Money v={(l.unitCost ?? 0) * l.qty} /><Sep />{tr("حاشیه:")} <Money v={l.qty * l.unitPrice - l.discount - (l.unitCost ?? 0) * l.qty} /></p> : null}
                </div>
                <div className="shrink-0 text-end">
                  <p className="font-semibold"><Money v={l.qty * l.unitPrice - l.discount} /></p>
                  <p className="text-xs text-muted"><bdi>{fmt.id(l.qty)}</bdi> × <Money v={l.unitPrice} /></p>
                </div>
              </div>
            );
          })}
        </InfoCard>

        {order.payments.length === 0 ? (
          <InfoCard title={tr("پرداخت‌ها")}><p className="py-3 text-center text-muted">{tr("هنوز پرداختی ثبت نشده")}</p></InfoCard>
        ) : (
          <InfoCard title={tr("پرداخت‌ها")} strip="green" meta={<Money v={tot.paid} />} flush>
            {order.payments.map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-4 py-2">
                <Badge icon={p.refund ? "arrowUp" : "arrowDown"} tone={p.refund ? "neutral" : "green"} size={32} />
                <div className={`min-w-0 flex-1 ${p.void ? "text-muted line-through" : ""}`}>
                  <p className="font-semibold"><Money v={p.amount} />{p.refund ? tr(" (بازپرداخت)") : ""}</p>
                  <p className="text-xs text-muted"><bdi>{fmt.dateI(p.date)}</bdi><Sep />{t(`m.${p.method}` as Key)}{p.ref ? <><Sep />{tr("پیگیری")} <bdi dir="ltr">{fmt.digits(p.ref)}</bdi></> : null}{p.note ? <><Sep />{p.note}</> : null}</p>
                  {p.void ? <p className="text-xs font-semibold text-danger no-underline">{tr("باطل شد:")} {p.void.reason}</p> : null}
                </div>
                {!p.void && !p.refund && !cancelled ? <button type="button" onClick={() => setVoidId(p.id)} aria-label={tr("ابطال {p}", { p: fmt.dayMonthI(p.date) })} className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-sm font-semibold text-danger underline active:bg-danger-soft">{tr("ابطال")}</button> : null}
              </div>
            ))}
          </InfoCard>
        )}

        <InfoCard title={tr("جمع‌بندی")}>
          <KV k={tr("جمع کالاها")} v={<Money v={tot.subtotal} />} />
          {tot.lineDiscount > 0 ? <KV k={tr("تخفیف کالاها")} v={<Money v={-tot.lineDiscount} />} /> : null}
          {order.invoiceDiscount > 0 ? <KV k={tr("تخفیف فاکتور")} v={<Money v={-order.invoiceDiscount} />} /> : null}
          {order.deliveryFee > 0 ? <KV k={tr("هزینهٔ ارسال")} v={<Money v={order.deliveryFee} />} /> : null}
          {returnedValue > 0 ? <KV k={tr("مرجوعی")} v={<Money v={-returnedValue} />} /> : null}
          <div className="mt-1 border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={tot.total} />} /></div>
          {!privacy && costKnown ? (
            <div className="mt-1 space-y-0 border-t border-dashed border-line pt-2">
              <KV k={tr("بهای تمام‌شده")} v={<Money v={cost} />} />
              <KV k={tr("سود ناخالص")} v={<Money v={revenue - returnedValue - cost} />} />
            </div>
          ) : null}
        </InfoCard>

        <InfoCard title={tr("یادداشت و سابقه")}>
          {order.notes ? <p className="mb-2 rounded-lg bg-surface p-3 text-sm">{order.notes}</p> : null}
          <ol className="space-y-1 text-sm text-muted">
            <li className="flex items-center gap-2"><Icon name="check" size={16} />{tr("ثبت")}<Sep /><bdi>{fmt.dateI(order.date)}</bdi></li>
            {order.deliveredDate ? <li className="flex items-center gap-2"><Icon name="check" size={16} />{tr("تحویل")}<Sep /><bdi>{fmt.dateI(order.deliveredDate)}</bdi></li> : null}
            {order.returns.map((r) => <li key={r.id} className="flex items-center gap-2"><Icon name="undo" size={16} />{tr("مرجوعی")}<Sep /><bdi>{fmt.dateI(r.date)}</bdi></li>)}
            {cancelled ? <li className="flex items-center gap-2"><Icon name="x" size={16} />{tr("لغو")}<Sep />{order.cancelReason}</li> : null}
          </ol>
        </InfoCard>
      </div>

      {sheet === "payment" ? <PaymentSheet order={order} onClose={() => setSheet(null)} /> : null}
      {voidId ? <VoidPaymentSheet order={order} paymentId={voidId} onClose={() => setVoidId(null)} /> : null}
      {sheet === "reminder" && customer && dueRow ? <ReminderSheet customer={customer} row={dueRow} onClose={() => setSheet(null)} /> : null}
      <Sheet open={sheet === "deliver"} onClose={() => setSheet(null)} title={tr("تحویل سفارش {number}؟", { number: fmt.id(order.number) })}
        footer={<div className="flex gap-2">
          <Button full size="lg" loading={delivering} onClick={async () => { setDelivering(true); setDeliverError(""); const r = await run((x) => x.orders.deliverOrder(order.number)); setDelivering(false); if (r.ok) { setSheet(null); toast(tr("سفارش {number} تحویل شد و فروش امروز ثبت شد", { number: fmt.id(order.number) })); } else setDeliverError(errorText(r.error)); }}>{tr("ثبت تحویل سفارش {number}", { number: fmt.id(order.number) })}</Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet(null)}>{tr("انصراف")}</Button>
        </div>}>
        {deliverError ? <Notice tone="danger">{deliverError}</Notice> : null}
        <p className="py-3">{fmt.id(order.lines.reduce((s, l) => s + l.qty, 0))}  {tr("کالا از موجودی کسر می‌شود و فروش امروز ثبت می‌شود. این کار برگشت‌پذیر نیست.")}</p>
      </Sheet>
    </Screen>
  );
}

