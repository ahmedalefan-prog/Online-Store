"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateField } from "@/components/DateField";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Chip, Empty, Money, Notice, NumberField, Panel, Section, Stepper, Tag } from "@/components/ui";
import { orderTotals } from "@/lib/data/orders";
import { useActions, useData } from "@/lib/data/store";
import { addDays, addMonths, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { Installment, Order } from "@/lib/types";

function generate(total: number, count: number, first: string, interval: "month" | "half"): Installment[] {
  const base = Math.floor(total / count / 1000) * 1000;
  return Array.from({ length: count }, (_, i) => ({
    n: i + 1, of: count,
    due: interval === "month" ? addMonths(first, i) : addDays(first, i * 15),
    amount: i === count - 1 ? total - base * (count - 1) : base,
    paid: 0,
  }));
}

export function InstallmentsScreen({ number }: { number: number }) {
  const { tr, fmt } = useSession();
  const data = useData();
  const order = data.orders.find((o) => o.number === number);
  const back = `/orders/${number}`;
  if (!order) return <Screen header={<DetailHeader title={tr("اقساط")} backHref="/orders" />}><Empty text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>;
  return <Editor key={number} order={order} back={back} fmtId={fmt.id(number)} />;
}

function Editor({ order, back, fmtId }: { order: Order; back: string; fmtId: string }) {
  const { tr, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const router = useRouter();
  const actions = useActions();
  const tot = orderTotals(order);
  const existing = order.installments.length > 0;
  const [changing, setChanging] = useState(false);
  const [count, setCount] = useState(3);
  const [first, setFirst] = useState(addDays(TODAY, 30));
  const [interval, setIntervalMode] = useState<"month" | "half">("month");
  const [rows, setRows] = useState<Installment[]>(() => {
    const g = generate(tot.remaining, 3, addDays(TODAY, 30), "month");
    if (state === "sum-mismatch" && g.length) g[0] = { ...g[0], amount: g[0].amount - 50_000 };
    return g;
  });
  const regen = (c: number, f: string, i: "month" | "half") => setRows(generate(tot.remaining, c, f, i));
  const sum = rows.reduce((s, r) => s + r.amount, 0);
  const diff = tot.remaining - sum;
  const paidAny = order.installments.some((i) => i.paid > 0);

  const header = <DetailHeader title={tr("اقساط سفارش {fmtId}", { fmtId })} backHref={back} />;
  if (order.status !== "delivered" || (tot.remaining <= 0 && !existing)) {
    return (
      <Screen header={header}>
        <Empty icon="check" text={tr("این سفارش باقی‌مانده ندارد")} action={<Button href={back}>{tr("بازگشت به سفارش {fmtId}", { fmtId })}</Button>} />
      </Screen>
    );
  }
  if (existing && !changing) {
    return (
      <Screen header={header}>
        <Section><Panel className="p-4"><p className="text-sm font-bold text-muted">{tr("باقی‌مانده")}</p><p className="text-3xl font-bold"><Money v={tot.remaining} /></p></Panel></Section>
        <Section title={tr("خطهٔ اقساط فعلی")}>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {order.installments.map((i) => (
              <li key={i.n} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-soft font-bold"><bdi>{fmt.id(i.n)}</bdi></span>
                <span className="min-w-0 flex-1"><span className="block font-bold"><Money v={i.amount} /></span><span className="text-sm text-muted"><bdi>{fmt.date(i.due)}</bdi></span></span>
                {i.paid >= i.amount ? <Tag icon="check" tone="ok">{tr("پرداخت‌شده")}</Tag> : <Tag icon="calendar">{tr("پرداخت‌نشده")}</Tag>}
              </li>
            ))}
          </ul>
        </Section>
        <Section className="space-y-2">
          <Button full variant="secondary" disabled={paidAny || state === "existing-plan"} onClick={() => setChanging(true)}>{tr("تغییر خطهٔ اقساط")}</Button>
          {paidAny || state === "existing-plan" ? <p className="text-sm text-muted">{tr("قسط پرداخت‌شده دارد؛ خطه قابل تغییر نیست.")}</p> : null}
        </Section>
      </Screen>
    );
  }

  const reason = rows.length === 0 ? tr("حداقل یک قسط لازم است") : diff !== 0 ? tr("{diff} اختلاف دارد", { diff: fmt.money(Math.abs(diff)) }) : "";
  return (
    <Screen header={header}
      bar={<div className="space-y-1">
        <Button full size="lg" disabled={!!reason} onClick={() => { actions.setInstallments(order.number, rows.map((r) => ({ ...r, of: rows.length }))); toast(tr("{rows} قسط ثبت شد", { rows: fmt.id(rows.length) })); router.push(back); }}>{tr("ثبت {rows} قسط برای سفارش {fmtId}", { rows: fmt.id(rows.length), fmtId })}</Button>
        {reason ? <p className="text-center text-sm font-medium text-danger" role="status">{reason}</p> : null}
      </div>} barHeight="8.5rem">
      <Section><Panel className="p-4"><p className="text-sm font-bold text-muted">{tr("باقی‌مانده")}</p><p className="text-3xl font-bold"><Money v={tot.remaining} /></p></Panel></Section>
      <Section className="space-y-4">
        <div className="flex items-center justify-between gap-3"><span className="font-bold">{tr("تعداد اقساط")}</span><Stepper label={tr("تعداد اقساط")} value={count} min={1} max={24} onChange={(v) => { setCount(v); regen(v, first, interval); }} /></div>
        <DateField label={tr("سررسید قسط اول")} value={first} minYear={1405} maxYear={1407} onChange={(v) => { setFirst(v); regen(count, v, interval); }} />
        <div role="radiogroup" aria-label={tr("فاصلهٔ اقساط")} className="flex gap-2">
          <Chip selected={interval === "month"} onClick={() => { setIntervalMode("month"); regen(count, first, "month"); }}>{tr("ماهانه")}</Chip>
          <Chip selected={interval === "half"} onClick={() => { setIntervalMode("half"); regen(count, first, "half"); }}>{tr("{fmt} روزه", { fmt: fmt.id(15) })}</Chip>
        </div>
      </Section>
      <Section title={tr("اقساط")}>
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.n} className="flex items-end gap-3 rounded-xl border border-line bg-panel p-3">
              <span className="flex size-9 shrink-0 items-center justify-center self-center rounded-full bg-soft font-bold"><bdi>{fmt.id(r.n)}</bdi></span>
              <div className="min-w-0 flex-1"><NumberField label={tr("قسط {n}، {due}", { n: fmt.id(r.n), due: fmt.date(r.due) })} value={r.amount} unit onChange={(v) => setRows(rows.map((x, k) => (k === i ? { ...x, amount: v ?? 0 } : x)))} /></div>
            </li>
          ))}
        </ul>
        <div className="mt-3">
          {diff === 0 ? <Notice icon="check">{tr("مجموع اقساط = باقی‌مانده")}</Notice> : <Notice tone="danger">{fmt.money(Math.abs(diff))}  {tr("اختلاف دارد")}</Notice>}
        </div>
      </Section>
    </Screen>
  );
}
