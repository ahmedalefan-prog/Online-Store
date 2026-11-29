"use client";
import Link from "next/link";
import { useState } from "react";
import { DueTag } from "@/components/DueBits";
import { PaymentSheet } from "@/components/PaymentSheet";
import { ReminderSheet, type ReminderRow } from "@/components/ReminderSheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Empty, Money, Notice, Panel, Section, Sep } from "@/components/ui";
import { dueRows, type DueRow } from "@/lib/data/orders";
import { useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";

export function DebtsScreen() {
  const { fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const rows = state === "empty" ? [] : dueRows(data.orders).filter((r) => r.days <= 7);
  const today = rows.filter((r) => r.days === 0);
  const overdue = rows.filter((r) => r.days < 0);
  const soon = rows.filter((r) => r.days > 0);
  const owing = [...today, ...overdue];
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
              <li key={`${r.orderNumber}-${r.n}`} className="rounded-xl border border-line bg-panel p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/customers/${r.customerId}`} className="inline-flex min-h-11 items-center font-bold text-accent underline">{c?.name}</Link>
                    <p className="text-sm text-muted">سفارش <bdi>{fmt.id(r.orderNumber)}</bdi><Sep />قسط <bdi>{fmt.id(r.n)}</bdi> از <bdi>{fmt.id(r.of)}</bdi><Sep /><bdi>{fmt.date(r.due)}</bdi></p>
                  </div>
                  <div className="text-end"><p className="font-bold"><Money v={r.amount - r.paid} /></p><DueTag days={r.days} /></div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPay(r)}>{`ثبت پرداخت ${fmt.money(r.amount - r.paid)}`}</Button>
                  <Button size="sm" variant="secondary" icon="chat" disabled={noPhone} onClick={() => setRemind(r)}>یادآوری واتساپ</Button>
                </div>
                {noPhone ? <p className="mt-1 text-sm text-muted">ابتدا شمارهٔ تلفن را اضافه کنید.</p> : null}
              </li>
            );
          })}
        </ul>
      </Section>
    );

  const reminderRow = (r: DueRow): ReminderRow => ({ orderNumber: r.orderNumber, n: r.n, amount: r.amount - r.paid, due: r.due, overdue: r.days < 0 });

  return (
    <Screen header={<DetailHeader title="بدهی‌های سررسید" backHref="/more" />}>
      {rows.length === 0 ? (
        <Empty icon="check" text="امروز قسط سررسیدی ندارید" action={<Button variant="secondary" href="/">بازگشت به خانه</Button>} />
      ) : (
        <>
          <Section>
            <Panel className="p-4">
              <p className="text-sm font-bold text-muted">سررسید امروز و معوق</p>
              <p className="text-2xl font-bold"><Money v={sum} /></p>
              <p className="text-sm text-muted">{fmt.id(owing.length)} قسط{soon.length ? <><Sep />{fmt.id(soon.length)} قسط تا ۷ روز آینده</> : null}</p>
            </Panel>
          </Section>
          {group("سررسید امروز", today)}
          {group("معوق", overdue)}
          {group("۷ روز آینده", soon)}
        </>
      )}
      {pay && payOrder ? <PaymentSheet order={payOrder} initialAmount={pay.amount - pay.paid} uiState={q.get("sheet") === "payment" ? state : null} onClose={() => setPay(null)} onPaid={() => toast("پرداخت ثبت شد؛ قسط از فهرست خارج شد")} /> : null}
      {remind && remindCustomer ? <ReminderSheet customer={remindCustomer} row={reminderRow(remind)} onClose={() => setRemind(null)} /> : null}
      {state === "after-payment" ? <div className="px-4"><Notice icon="check">پرداخت ثبت شد؛ قسط از فهرست خارج شد.</Notice></div> : null}
    </Screen>
  );
}
