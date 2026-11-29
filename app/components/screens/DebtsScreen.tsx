"use client";
import Link from "next/link";
import { useState } from "react";
import { DueTag } from "@/components/DueBits";
import { ReminderSheet, type ReminderRow } from "@/components/ReminderSheet";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { BigFigure, BigMoney, StripCard, Button, Empty, Money, Section, Sep } from "@/components/ui";
import { PayForOrder } from "@/components/PaymentSheet";
import { QueryView } from "@/components/States";
import { normText } from "@/lib/data/search";
import { useQuery } from "@/lib/data/provider";
import type { DueInstallment as DueRow } from "@/lib/db/repositories/orders";
import { addDaysIso, tehranDate } from "@/lib/domain/dates";
import { useQ, useSession } from "@/lib/session";

export function DebtsScreen() {
  const res = useQuery(async (r) => {
    // Unpaid installments due within 7 days (overdue ones included), with the customers' phones for the reminder button.
    const rows = await r.orders.dueInstallments({ until: addDaysIso(tehranDate(new Date()), 7) });
    const ids = [...new Set(rows.map((x) => x.customerId).filter((x): x is string => !!x))];
    const cs = await Promise.all(ids.map((id) => r.parties.getCustomer(id)));
    return { rows, customers: new Map(cs.filter((c) => c !== null).map((c) => [c!.id, c!])) };
  });
  return <QueryView q={res} rows={4} skeleton={<Screen header={<ListHeader title="" backHref="/more" />}><div className="px-4 pt-3"><div className="h-56 animate-pulse rounded-xl bg-soft" role="status" aria-busy="true" /></div></Screen>}>{(d) => <Debts rows={d.rows} customers={d.customers} />}</QueryView>;
}

type Cust = NonNullable<Awaited<ReturnType<import("@/lib/data/provider").Repo["parties"]["getCustomer"]>>>;
function Debts({ rows, customers }: { rows: DueRow[]; customers: Map<string, Cust> }) {
  const { tr, fmt, toast } = useSession();
  const q = useQ();
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");
  const [when, setWhen] = useState<"today" | "overdue" | "soon" | null>(["today", "overdue", "soon"].includes(q.get("when") ?? "") ? (q.get("when") as "today" | "overdue" | "soon") : null);
  const needle = normText(text);
  const shown = rows.filter((r) => !needle || normText(r.customerName ?? "").includes(needle));
  const today = shown.filter((r) => r.days === 0 && (!when || when === "today"));
  const overdue = shown.filter((r) => r.days < 0 && (!when || when === "overdue"));
  const soon = shown.filter((r) => r.days > 0 && (!when || when === "soon"));
  const owing = rows.filter((r) => r.days <= 0);
  const sum = owing.reduce((s, r) => s + r.amount - r.paid, 0);
  const [pay, setPay] = useState<DueRow | null>(null);
  const [remind, setRemind] = useState<DueRow | null>(null);
  const remindCustomer = remind?.customerId ? customers.get(remind.customerId) : undefined;

  const group = (title: string, list: DueRow[]) =>
    list.length === 0 ? null : (
      <Section title={`${title} (${fmt.id(list.length)})`}>
        <ul className="space-y-2">
          {list.map((r) => {
            const c = r.customerId ? customers.get(r.customerId) : undefined;
            const noPhone = !c?.phone;
            return (
              <li key={r.id} className="card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {r.customerId ? <Link href={`/customers/view/?id=${r.customerId}`} className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{r.customerName}</Link> : <span className="inline-flex min-h-11 items-center font-semibold">{tr("بدون مشتری")}</span>}
                    <p className="text-sm text-muted">{tr("سفارش")} <bdi>{fmt.id(r.orderNumber)}</bdi><Sep />{tr("قسط")} <bdi>{fmt.id(r.n)}</bdi>  {tr("از")} <bdi>{fmt.id(r.of)}</bdi><Sep /><bdi>{fmt.dateI(r.due)}</bdi></p>
                  </div>
                  <div className="text-end"><p className="font-semibold"><Money v={r.amount - r.paid} /></p><DueTag days={r.days} /></div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPay(r)}>{tr("ثبت پرداخت {paid}", { paid: fmt.money(r.amount - r.paid) })}</Button>
                  <Button size="sm" variant="secondary" icon="chat" disabled={noPhone} onClick={() => setRemind(r)}>{tr("یادآوری واتساپ")}</Button>
                </div>
                {noPhone ? <p className="mt-1 text-sm text-muted">{tr("ابتدا شمارهٔ تلفن را اضافه کنید.")}</p> : null}
              </li>
            );
          })}
        </ul>
      </Section>
    );

  const whenLabel = { today: tr("سررسید امروز"), overdue: tr("معوق"), soon: tr("۷ روز آینده") };
  const filterGroups: FilterGroup[] = [{ id: "when", label: tr("سررسید"), value: when, onChange: (v) => setWhen(v as typeof when), options: (["today", "overdue", "soon"] as const).map((k) => ({ value: k, label: whenLabel[k] })) }];
  const noMatch = today.length + overdue.length + soon.length === 0;

  const reminderRow = (r: DueRow): ReminderRow => ({ orderNumber: r.orderNumber, n: r.n, amount: r.amount - r.paid, due: r.due, overdue: r.days < 0, installmentId: r.id });

  return (
    <Screen header={<ListHeader title={tr("بدهی‌های سررسید")} backHref="/more" search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام مشتری") }} filter={{ count: when ? 1 : 0, onOpen: () => setSheet(true) }} />}>
      {rows.length === 0 ? (
        <Empty icon="check" text={tr("امروز قسط سررسیدی ندارید")} action={<Button variant="secondary" href="/">{tr("بازگشت به خانه")}</Button>} />
      ) : (
        <>
          <Section>
            <StripCard strip="orange" pad="px-4 pt-3 pb-4">
              <BigFigure caption={tr("سررسید امروز و معوق")}><BigMoney v={sum} /></BigFigure>
              <p className="mt-1 text-center text-sm text-muted">{fmt.id(owing.length)}  {tr("قسط")}{soon.length ? <><Sep />{fmt.id(soon.length)}  {tr("قسط تا ۷ روز آینده")}</> : null}</p>
            </StripCard>
          </Section>
          <ActiveFilters labels={when ? [whenLabel[when]] : []} onClear={() => setWhen(null)} />
          {noMatch ? <Empty icon="search" text={tr("قسطی با این جستجو پیدا نشد")} action={<Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); setWhen(null); }}>{tr("پاک کردن فیلترها")}</Button>} /> : null}
          {group(tr("سررسید امروز"), today)}
          {group(tr("معوق"), overdue)}
          {group(tr("۷ روز آینده"), soon)}
        </>
      )}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} groups={filterGroups} resultCount={today.length + overdue.length + soon.length} activeCount={when ? 1 : 0} onClear={() => setWhen(null)} />
      {pay ? <PayForOrder number={pay.orderNumber} amount={pay.amount - pay.paid} onClose={() => setPay(null)} onPaid={() => toast(tr("پرداخت ثبت شد؛ قسط از فهرست خارج شد"))} /> : null}
      {remind && remindCustomer ? <ReminderSheet customer={remindCustomer} row={reminderRow(remind)} onClose={() => setRemind(null)} /> : null}
    </Screen>
  );
}
