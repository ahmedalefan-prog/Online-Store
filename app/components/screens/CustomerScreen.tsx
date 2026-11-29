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
import { BigFigure, BigMoney, StripCard, Button, Digits, Empty, Money, Panel, Section, TextField, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { QueryView } from "@/components/States";
import { useQuery, useRun } from "@/lib/data/provider";
import type { OrderView } from "@/lib/db/repositories/orders";
import { diffDaysIso, tehranDate } from "@/lib/domain/dates";
import { toLatinDigits } from "@/lib/format";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";

export function CustomerScreen({ id }: { id: string }) {
  const { tr } = useSession();
  // The customer, and the full views of their latest 20 orders (installments and payments come from those).
  const res = useQuery(async (r) => {
    const customer = await r.parties.getCustomer(id);
    if (!customer) return { customer: null, orders: [] as OrderView[] };
    const list = await r.orders.listOrders({ customerId: id, limit: 20 });
    const full = await Promise.all(list.map((o) => r.orders.getOrder(o.number)));
    return { customer, orders: full.filter((o): o is OrderView => o !== null) };
  }, [id]);
  return (
    <QueryView q={res} rows={4}>
      {({ customer, orders }) => customer ? <Body customer={customer} orders={orders} /> : (
        <Screen header={<DetailHeader title={tr("مشتری")} backHref="/more" />}><Empty text={tr("این مشتری پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>
      )}
    </QueryView>
  );
}

type Cust = NonNullable<Awaited<ReturnType<import("@/lib/data/provider").Repo["parties"]["getCustomer"]>>>;
type Inst = { orderNumber: number; id: string; n: number; of: number; due: string; amount: number; paid: number; days: number };

function Body({ customer, orders }: { customer: Cust; orders: OrderView[] }) {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const run = useRun();
  const errorText = useErrorText();
  const today = tehranDate(new Date());
  const [payFor, setPayFor] = useState<{ order: number; amount: number } | null>(null);
  const [remind, setRemind] = useState<ReminderRow | null>(null);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: customer.name, phone: customer.phone ?? "", address: customer.address ?? "" });
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [initRemind, setInitRemind] = useState(state === "reminder" || state === "no-whatsapp");

  const installments: Inst[] = orders
    .filter((o) => o.status === "delivered")
    .flatMap((o) => o.installments.map((i) => ({ orderNumber: o.number, id: i.id, n: i.n, of: i.of, due: i.due, amount: i.amount, paid: i.paid, days: diffDaysIso(i.due, today) })))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.orderNumber - b.orderNumber));
  const unpaid = installments.filter((i) => i.paid < i.amount);
  const oldest = unpaid[0];
  const toRow = (i: Inst): ReminderRow => ({ orderNumber: i.orderNumber, n: i.n, amount: i.amount - i.paid, due: i.due, overdue: i.days < 0, installmentId: i.id });
  const openRemind = initRemind && oldest && customer.phone ? toRow(oldest) : null;
  const activeRemind = remind ?? openRemind;
  const payOrder = payFor ? orders.find((o) => o.number === payFor.order) : undefined;
  const noPhone = !customer.phone;
  const debtOrder = orders.find((o) => o.status === "delivered" && o.totals.remaining > 0);
  const payments = orders.flatMap((o) => o.payments.filter((p) => !p.refund && !p.void)).sort((a, b) => (a.at < b.at ? 1 : -1));
  const v = { debt: customer.debt, installments };

  async function saveCustomer() {
    setSaving(true);
    setSaveError("");
    const r = await run((x) => x.parties.updateCustomer(customer.id, { name: form.name.trim(), phone: toLatinDigits(form.phone).replace(/\s/g, ""), address: form.address }));
    setSaving(false);
    if (!r.ok) { setSaveError(errorText(r.error)); return; }
    setEdit(false);
    toast(tr("مشتری ذخیره شد"));
  }

  const primary = oldest
    ? <Button full size="lg" icon="wallet" onClick={() => setPayFor({ order: oldest.orderNumber, amount: oldest.amount - oldest.paid })}>{tr("ثبت پرداخت {paid}", { paid: fmt.money(oldest.amount - oldest.paid) })}</Button>
    : debtOrder
      ? <Button full size="lg" icon="wallet" onClick={() => setPayFor({ order: debtOrder.number, amount: debtOrder.totals.remaining })}>{tr("ثبت پرداخت {remaining}", { remaining: fmt.money(debtOrder.totals.remaining) })}</Button>
      : <Button full size="lg" icon="orders" href={`/orders/new?customer=${customer.id}`}>{tr("سفارش جدید برای {split}", { split: customer.name.split(" ")[0] })}</Button>;

  return (
    <Screen header={<DetailHeader title={customer.name} backHref="/debts" extra={<Button size="sm" variant="ghost" icon="edit" onClick={() => setEdit(true)}>{tr("ویرایش")}</Button>} />} bar={primary} barHeight="6.5rem">
      <Section>
        <Panel className="space-y-1 p-4">
          <p className="flex items-center gap-2">
            <Icon name="phone" size={18} className="text-muted" />
            {customer.phone ? <><Digits v={customer.phone} className="font-semibold" /><a href={`tel:${customer.phone}`} aria-label={tr("تماس با {name}", { name: customer.name })} className="inline-flex size-11 items-center justify-center rounded-full text-blue-text hover:bg-accent-soft"><Icon name="phone" /></a></> : <span className="text-muted">{tr("شماره‌ای ثبت نشده")}</span>}
          </p>
          <p className="flex items-center gap-2 text-sm text-muted"><Icon name="info" size={18} />{customer.city ?? tr("بدون شهر")}</p>
        </Panel>
      </Section>

      <Section>
        <StripCard strip={v.debt > 0 ? "orange" : undefined} pad="px-4 pt-3 pb-4">
          {v.debt > 0 ? (
            <BigFigure caption={tr("بدهی")}><BigMoney v={v.debt} /></BigFigure>
          ) : <p className="flex items-center justify-center gap-2 py-2 text-base font-semibold text-green-text"><Icon name="check" />{tr("بدهی ندارد")}</p>}
          <p className="mt-1 text-center text-sm text-muted">{tr("اعتبار:")} <Money v={customer.credit} /></p>
        </StripCard>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" icon="orders" href={`/orders/new?customer=${customer.id}`}>{tr("سفارش جدید")}</Button>
          <Button variant="secondary" icon="chat" disabled={noPhone || !oldest} onClick={() => oldest && setRemind(toRow(oldest))}>{tr("یادآوری واتساپ")}</Button>
        </div>
        {noPhone ? <p className="mt-1 text-sm text-muted">{tr("ابتدا شمارهٔ تلفن را اضافه کنید.")}</p> : null}
        {customer.reminders.length ? <p className="mt-1 text-sm text-muted">{tr("یادآوری آماده شد {reminders}", { reminders: fmt.dateI(customer.reminders[customer.reminders.length - 1]) })}</p> : null}
      </Section>

      <Section title={tr("اقساط")}>
        {v.installments.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-5 text-center text-muted">{tr("قسطی ندارد")}</p> : (
          <ul className="divide-y divide-line overflow-hidden card">
            {v.installments.map((i) => (
              <li key={i.id} className="space-y-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{tr("قسط")} <bdi>{fmt.id(i.n)}</bdi>  {tr("از")} <bdi>{fmt.id(i.of)}</bdi><Sep />{tr("سفارش")} <bdi>{fmt.id(i.orderNumber)}</bdi></p>
                    <p className="text-sm text-muted"><bdi>{fmt.dateI(i.due)}</bdi><Sep /><Money v={i.amount} />{i.paid > 0 ? <><Sep />{tr("پرداخت‌شده")} <Money v={i.paid} /></> : null}</p>
                  </div>
                  <DueTag days={i.days} paid={i.paid >= i.amount} />
                </div>
                {i.days <= 0 && i.paid < i.amount ? (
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
        {orders.length === 0 ? (
          <Empty icon="orders" text={tr("هنوز سفارشی ندارد")} action={<Button href={`/orders/new?customer=${customer.id}`}>{tr("سفارش جدید")}</Button>} />
        ) : (
          <ul className="divide-y divide-line overflow-hidden card">
            {orders.map((o) => (
              <li key={o.number}>
                <Link href={`/orders/view/?n=${o.number}`} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-soft">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t("orders.number", { n: fmt.id(o.number) })}<Sep /><Money v={o.totals.total} /></span>
                    <span className="mt-1 flex flex-wrap gap-1 text-sm text-muted"><bdi>{fmt.dateI(o.date)}</bdi><StatusTag status={o.status} /><PayTag status={o.payStatus} /></span>
                  </span>
                  <Icon name="chevron" size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {payments.length > 0 ? (
        <Section title={tr("پرداخت‌ها")}>
          <ul className="divide-y divide-line overflow-hidden card">
            {payments.slice(0, 6).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span><bdi>{fmt.dateI(p.date)}</bdi><Sep />{t(`m.${p.method}` as Key)}</span><span className="font-semibold"><Money v={p.amount} /></span></li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={tr("نشانی و یادداشت")}>
        <p className="card p-3 text-sm leading-7">{customer.address || tr("نشانی ثبت نشده")}{customer.notes ? <><br />{customer.notes}</> : null}</p>
      </Section>

      {payFor && payOrder ? <PaymentSheet order={payOrder} initialAmount={payFor.amount} onClose={() => setPayFor(null)} /> : null}
      {activeRemind ? <ReminderSheet customer={customer} row={activeRemind} noWhatsapp={state === "no-whatsapp"} onClose={() => { setRemind(null); setInitRemind(false); }} /> : null}
      <Sheet open={edit} onClose={() => setEdit(false)} title={tr("ویرایش مشتری")} footer={<Button full size="lg" loading={saving} disabled={!form.name.trim()} onClick={() => void saveCustomer()}>{tr("ذخیرهٔ مشتری")}</Button>}>
        <div className="space-y-3 pt-2">
          <TextField label={tr("نام")} value={form.name} onChange={(x) => setForm({ ...form, name: x })} error={!form.name.trim() ? tr("نام را وارد کنید") : ""} />
          <TextField label={tr("شمارهٔ تلفن")} value={form.phone} onChange={(x) => { setForm({ ...form, phone: x }); setSaveError(""); }} dir="ltr" error={saveError} />
          <TextField label={tr("نشانی")} value={form.address} onChange={(x) => setForm({ ...form, address: x })} />
        </div>
      </Sheet>
    </Screen>
  );
}
