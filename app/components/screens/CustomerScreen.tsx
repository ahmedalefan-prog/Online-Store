"use client";
import Link from "next/link";
import { useState } from "react";
import { DueTag } from "@/components/DueBits";
import { Icon } from "@/components/Icon";
import { PayTag, StatusTag } from "@/components/OrderBits";
import { PaymentSheet } from "@/components/PaymentSheet";
import { ReminderSheet, type ReminderRow } from "@/components/ReminderSheet";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Digits, Empty, Money, Panel, Section, TextField, Sep } from "@/components/ui";
import { customerView, orderTotals, payStatus } from "@/lib/data/orders";
import { useActions, useData } from "@/lib/data/store";
import { diffDays, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";

export function CustomerScreen({ id }: { id: string }) {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const customer = data.customers.find((c) => c.id === id);
  const [payFor, setPayFor] = useState<{ order: number; amount: number } | null>(null);
  const [remind, setRemind] = useState<ReminderRow | null>(null);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: customer?.name ?? "", phone: customer?.phone ?? "", address: customer?.address ?? "" });
  const [initRemind, setInitRemind] = useState(state === "reminder" || state === "no-whatsapp");

  if (!customer) return <Screen header={<DetailHeader title={tr("مشتری")} backHref="/more" />}><Empty text={tr("این مشتری پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>;
  const v = customerView(data.orders, customer);
  const unpaid = v.installments.filter((i) => i.paid < i.amount);
  const oldest = unpaid[0];
  const toRow = (i: (typeof unpaid)[number]): ReminderRow => ({ orderNumber: i.orderNumber, n: i.n, amount: i.amount - i.paid, due: i.due, overdue: i.days < 0 });
  const openRemind = initRemind && oldest && customer.phone ? toRow(oldest) : null;
  const activeRemind = remind ?? openRemind;
  const payOrder = payFor ? data.orders.find((o) => o.number === payFor.order) : undefined;
  const noPhone = !customer.phone;
  const debtOrder = v.orders.find((o) => o.status === "delivered" && orderTotals(o).remaining > 0);

  const primary = oldest
    ? <Button full size="lg" icon="wallet" onClick={() => setPayFor({ order: oldest.orderNumber, amount: oldest.amount - oldest.paid })}>{tr("ثبت پرداخت {paid}", { paid: fmt.money(oldest.amount - oldest.paid) })}</Button>
    : debtOrder
      ? <Button full size="lg" icon="wallet" onClick={() => setPayFor({ order: debtOrder.number, amount: orderTotals(debtOrder).remaining })}>{tr("ثبت پرداخت {remaining}", { remaining: fmt.money(orderTotals(debtOrder).remaining) })}</Button>
      : <Button full size="lg" icon="orders" href={`/orders/new?customer=${customer.id}`}>{tr("سفارش جدید برای {split}", { split: customer.name.split(" ")[0] })}</Button>;

  return (
    <Screen header={<DetailHeader title={customer.name} backHref="/debts" extra={<Button size="sm" variant="ghost" icon="edit" onClick={() => setEdit(true)}>{tr("ویرایش")}</Button>} />} bar={primary} barHeight="6.5rem">
      <Section>
        <Panel className="space-y-1 p-4">
          <p className="flex items-center gap-2">
            <Icon name="phone" size={18} className="text-muted" />
            {customer.phone ? <><Digits v={customer.phone} className="font-bold" /><a href={`tel:${customer.phone}`} aria-label={tr("تماس با {name}", { name: customer.name })} className="inline-flex size-11 items-center justify-center rounded-full text-accent hover:bg-accent-soft"><Icon name="phone" /></a></> : <span className="text-muted">{tr("شماره‌ای ثبت نشده")}</span>}
          </p>
          <p className="flex items-center gap-2 text-sm text-muted"><Icon name="info" size={18} />{customer.city}</p>
        </Panel>
      </Section>

      <Section>
        <Panel className="p-4">
          {v.debt > 0 ? (
            <>
              <p className="text-sm font-bold text-muted">{tr("بدهی")}</p>
              <p className="text-3xl font-bold text-warn"><Money v={v.debt} /></p>
            </>
          ) : <p className="flex items-center gap-2 text-lg font-bold"><Icon name="check" />{tr("بدهی ندارد")}</p>}
          <p className="mt-1 text-sm text-muted">{tr("اعتبار:")} <Money v={customer.credit} /></p>
        </Panel>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" icon="orders" href={`/orders/new?customer=${customer.id}`}>{tr("سفارش جدید")}</Button>
          <Button variant="secondary" icon="chat" disabled={noPhone || !oldest} onClick={() => oldest && setRemind(toRow(oldest))}>{tr("یادآوری واتساپ")}</Button>
        </div>
        {noPhone ? <p className="mt-1 text-sm text-muted">{tr("ابتدا شمارهٔ تلفن را اضافه کنید.")}</p> : null}
        {customer.reminders.length ? <p className="mt-1 text-sm text-muted">{tr("یادآوری آماده شد {reminders}", { reminders: fmt.date(customer.reminders[customer.reminders.length - 1]) })}</p> : null}
      </Section>

      <Section title={tr("اقساط")}>
        {v.installments.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-5 text-center text-muted">{tr("قسطی ندارد")}</p> : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {v.installments.map((i) => (
              <li key={`${i.orderNumber}-${i.n}`} className="space-y-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold">{tr("قسط")} <bdi>{fmt.id(i.n)}</bdi>  {tr("از")} <bdi>{fmt.id(i.of)}</bdi><Sep />{tr("سفارش")} <bdi>{fmt.id(i.orderNumber)}</bdi></p>
                    <p className="text-sm text-muted"><bdi>{fmt.date(i.due)}</bdi><Sep /><Money v={i.amount} />{i.paid > 0 ? <><Sep />{tr("پرداخت‌شده")} <Money v={i.paid} /></> : null}</p>
                  </div>
                  <DueTag days={diffDays(i.due, TODAY)} />
                </div>
                {i.days <= 0 ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setPayFor({ order: i.orderNumber, amount: i.amount - i.paid })}>{tr("ثبت پرداخت قسط {n}", { n: fmt.id(i.n) })}</Button>
                    <Button size="sm" variant="secondary" icon="chat" disabled={noPhone} onClick={() => setRemind(toRow(i))}>{tr("یادآوری واتساپ")}</Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={tr("سفارش‌ها")}>
        {v.orders.length === 0 ? (
          <Empty icon="orders" text={tr("هنوز سفارشی ندارد")} action={<Button href={`/orders/new?customer=${customer.id}`}>{tr("سفارش جدید")}</Button>} />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {v.orders.map((o) => (
              <li key={o.number}>
                <Link href={`/orders/${o.number}`} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-soft">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{t("orders.number", { n: fmt.id(o.number) })}<Sep /><Money v={orderTotals(o).total} /></span>
                    <span className="mt-1 flex flex-wrap gap-1 text-sm text-muted"><bdi>{fmt.date(o.date)}</bdi><StatusTag status={o.status} /><PayTag status={payStatus(o)} /></span>
                  </span>
                  <Icon name="chevron" size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {v.payments.length > 0 ? (
        <Section title={tr("پرداخت‌ها")}>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {v.payments.slice(0, 6).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span><bdi>{fmt.date(p.date)}</bdi><Sep />{t(`m.${p.method}` as Key)}</span><span className="font-bold"><Money v={p.amount} /></span></li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={tr("نشانی و یادداشت")}>
        <p className="rounded-xl border border-line bg-panel p-3 text-sm leading-7">{customer.address ?? tr("نشانی ثبت نشده")}{customer.notes ? <><br />{customer.notes}</> : null}</p>
      </Section>

      {payFor && payOrder ? <PaymentSheet order={payOrder} initialAmount={payFor.amount} onClose={() => setPayFor(null)} /> : null}
      {activeRemind ? <ReminderSheet customer={customer} row={activeRemind} noWhatsapp={state === "no-whatsapp"} onClose={() => { setRemind(null); setInitRemind(false); }} /> : null}
      <Sheet open={edit} onClose={() => setEdit(false)} title={tr("ویرایش مشتری")} footer={<Button full size="lg" disabled={!form.name.trim()} onClick={() => { actions.updateCustomer(customer.id, { name: form.name.trim(), phone: form.phone.replace(/\D/g, "") || undefined, address: form.address }); setEdit(false); toast(tr("مشتری ذخیره شد")); }}>{tr("ذخیرهٔ مشتری")}</Button>}>
        <div className="space-y-3 pt-2">
          <TextField label={tr("نام")} value={form.name} onChange={(x) => setForm({ ...form, name: x })} error={!form.name.trim() ? tr("نام را وارد کنید") : ""} />
          <TextField label={tr("شمارهٔ تلفن")} value={form.phone} onChange={(x) => setForm({ ...form, phone: x })} dir="ltr" />
          <TextField label={tr("نشانی")} value={form.address} onChange={(x) => setForm({ ...form, address: x })} />
        </div>
      </Sheet>
    </Screen>
  );
}
