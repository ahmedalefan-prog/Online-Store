"use client";
import Link from "next/link";
import { useState } from "react";
import { DueTag } from "@/components/DueBits";
import { PaymentSheet } from "@/components/PaymentSheet";
import { ReminderSheet, type ReminderRow } from "@/components/ReminderSheet";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { BigFigure, BigMoney, StripCard, Button, Empty, Money, Notice, Section, Sep } from "@/components/ui";
import { dueRows, type DueRow } from "@/lib/data/orders";
import { normText } from "@/lib/data/search";
import { useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";

export function DebtsScreen() {
  const { tr, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const rows = state === "empty" ? [] : dueRows(data.orders).filter((r) => r.days <= 7);
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");
  const [when, setWhen] = useState<"today" | "overdue" | "soon" | null>(["today", "overdue", "soon"].includes(q.get("when") ?? "") ? (q.get("when") as "today" | "overdue" | "soon") : null);
  const needle = normText(text);
  const shown = rows.filter((r) => !needle || normText(data.customers.find((c) => c.id === r.customerId)?.name ?? "").includes(needle));
  const today = shown.filter((r) => r.days === 0 && (!when || when === "today"));
  const overdue = shown.filter((r) => r.days < 0 && (!when || when === "overdue"));
  const soon = shown.filter((r) => r.days > 0 && (!when || when === "soon"));
  const owing = rows.filter((r) => r.days <= 0);
  const sum = owing.reduce((s, r) => s + r.amount - r.paid, 0);
  const [pay, setPay] = useState<DueRow | null>(() => (q.get("sheet") === "payment" && rows[0] ? rows[0] : null));
  const [remind, setRemind] = useState<DueRow | null>(null);
  const payOrder = pay ? data.orders.find((o) => o.number === pay.orderNumber) : undefined;
  const remindCustomer = remind ? data.customers.find((c) => c.id === remind.customerId) : undefined;

  const group = (title: string, list: DueRow[]) =>
    list.length === 0 ? null : (
      <Section title={`${title} (${fmt.id(list.length)})`}>
        <ul className="space-y-2">
          {list.map((r) => {
            const c = data.customers.find((x) => x.id === r.customerId);
            const noPhone = !c?.phone || (state === "no-phone" && r === rows[0]);
            return (
              <li key={`${r.orderNumber}-${r.n}`} className="card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/customers/${r.customerId}`} className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{c?.name}</Link>
                    <p className="text-sm text-muted">{tr("سفارش")} <bdi>{fmt.id(r.orderNumber)}</bdi><Sep />{tr("قسط")} <bdi>{fmt.id(r.n)}</bdi>  {tr("از")} <bdi>{fmt.id(r.of)}</bdi><Sep /><bdi>{fmt.date(r.due)}</bdi></p>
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

  const reminderRow = (r: DueRow): ReminderRow => ({ orderNumber: r.orderNumber, n: r.n, amount: r.amount - r.paid, due: r.due, overdue: r.days < 0 });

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
      {pay && payOrder ? <PaymentSheet order={payOrder} initialAmount={pay.amount - pay.paid} uiState={q.get("sheet") === "payment" ? state : null} onClose={() => setPay(null)} onPaid={() => toast(tr("پرداخت ثبت شد؛ قسط از فهرست خارج شد"))} /> : null}
      {remind && remindCustomer ? <ReminderSheet customer={remindCustomer} row={reminderRow(remind)} onClose={() => setRemind(null)} /> : null}
      {state === "after-payment" ? <div className="px-4"><Notice icon="check">{tr("پرداخت ثبت شد؛ قسط از فهرست خارج شد.")}</Notice></div> : null}
    </Screen>
  );
}
