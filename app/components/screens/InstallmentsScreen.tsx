"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateField } from "@/components/DateField";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { BigFigure, BigMoney, StripCard, Button, Chip, Empty, Money, Notice, NumberField, Section, Stepper, Tag } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { OrderView } from "@/lib/db/repositories/orders";
import { addDaysIso, solarToIso, tehranDate } from "@/lib/domain/dates";
import { equalPlan } from "@/lib/domain/installments";
import { useSession } from "@/lib/session";

type Row = { due: string; amount: number };

function generate(total: number, count: number, first: string, interval: "month" | "half"): Row[] {
  const amounts = equalPlan(total, count, first).map((r) => r.amount);
  return amounts.map((amount, i) => ({ amount, due: addDaysIso(first, interval === "month" ? 30 * i : 15 * i) }));
}

export function InstallmentsScreen({ number }: { number: number }) {
  const { tr, fmt } = useSession();
  const q = useQuery((r) => r.orders.getOrder(number), [number]);
  const back = `/orders/view/?n=${number}`;
  return (
    <QueryView q={q} rows={3}>
      {(order) => order ? <Editor key={number} order={order} back={back} fmtId={fmt.id(number)} /> : (
        <Screen header={<DetailHeader title={tr("اقساط")} backHref="/orders" />}><Empty text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>
      )}
    </QueryView>
  );
}

function Editor({ order, back, fmtId }: { order: OrderView; back: string; fmtId: string }) {
  const { tr, fmt, toast } = useSession();
  const router = useRouter();
  const run = useRun();
  const errorText = useErrorText();
  const tot = order.totals;
  const existing = order.installments.length > 0;
  const today = tehranDate(new Date());
  const [changing, setChanging] = useState(false);
  const [count, setCount] = useState(3);
  const [first, setFirst] = useState(addDaysIso(today, 30));
  const [interval, setIntervalMode] = useState<"month" | "half">("month");
  const [rows, setRows] = useState<Row[]>(() => generate(tot.remaining, 3, addDaysIso(today, 30), "month"));
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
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
        <Section><StripCard strip="orange" pad="px-4 pt-3 pb-4"><BigFigure caption={tr("باقی‌مانده")}><BigMoney v={tot.remaining} /></BigFigure></StripCard></Section>
        <Section title={tr("خطهٔ اقساط فعلی")}>
          <ul className="divide-y divide-line overflow-hidden card">
            {order.installments.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-soft font-semibold"><bdi>{fmt.id(i.n)}</bdi></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold"><Money v={i.amount} /></span><span className="text-sm text-muted"><bdi>{fmt.dateI(i.due)}</bdi></span></span>
                {i.paid >= i.amount ? <Tag icon="check" tone="ok">{tr("پرداخت‌شده")}</Tag> : <Tag icon="calendar">{tr("پرداخت‌نشده")}</Tag>}
              </li>
            ))}
          </ul>
        </Section>
        <Section className="space-y-2">
          <Button full variant="secondary" disabled={paidAny} onClick={() => setChanging(true)}>{tr("تغییر خطهٔ اقساط")}</Button>
          {paidAny ? <p className="text-sm text-muted">{tr("قسط پرداخت‌شده دارد؛ خطه قابل تغییر نیست.")}</p> : null}
        </Section>
      </Screen>
    );
  }

  async function save() {
    setBusy(true);
    setServerError("");
    const r = await run((x) => x.orders.setInstallments(order.number, rows));
    setBusy(false);
    if (r.ok) { toast(tr("{rows} قسط ثبت شد", { rows: fmt.id(rows.length) })); router.push(back); } else setServerError(errorText(r.error));
  }
  const reason = rows.length === 0 ? tr("حداقل یک قسط لازم است") : diff !== 0 ? tr("{diff} اختلاف دارد", { diff: fmt.money(Math.abs(diff)) }) : "";
  return (
    <Screen header={header}
      bar={<div className="space-y-1">
        <Button full size="lg" disabled={!!reason} loading={busy} onClick={() => void save()}>{tr("ثبت {rows} قسط برای سفارش {fmtId}", { rows: fmt.id(rows.length), fmtId })}</Button>
        {reason || serverError ? <p className="text-center text-sm font-normal text-danger" role="status">{reason || serverError}</p> : null}
      </div>} barHeight="8.5rem">
      <Section><StripCard strip="orange" pad="px-4 pt-3 pb-4"><BigFigure caption={tr("باقی‌مانده")}><BigMoney v={tot.remaining} /></BigFigure></StripCard></Section>
      <Section className="space-y-4">
        <div className="flex items-center justify-between gap-3"><span className="font-semibold">{tr("تعداد اقساط")}</span><Stepper label={tr("تعداد اقساط")} value={count} min={1} max={24} onChange={(v) => { setCount(v); regen(v, first, interval); }} /></div>
        <DateField label={tr("سررسید قسط اول")} value={fmt.sol(first)} minYear={1405} maxYear={1407} onChange={(v) => { const iso = solarToIso(v); setFirst(iso); regen(count, iso, interval); }} />
        <div role="radiogroup" aria-label={tr("فاصلهٔ اقساط")} className="flex gap-2">
          <Chip selected={interval === "month"} onClick={() => { setIntervalMode("month"); regen(count, first, "month"); }}>{tr("ماهانه")}</Chip>
          <Chip selected={interval === "half"} onClick={() => { setIntervalMode("half"); regen(count, first, "half"); }}>{tr("{fmt} روزه", { fmt: fmt.id(15) })}</Chip>
        </div>
      </Section>
      <Section title={tr("اقساط")}>
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex items-end gap-3 card p-3">
              <span className="flex size-9 shrink-0 items-center justify-center self-center rounded-full bg-soft font-semibold"><bdi>{fmt.id(i + 1)}</bdi></span>
              <div className="min-w-0 flex-1"><NumberField label={tr("قسط {n}، {due}", { n: fmt.id(i + 1), due: fmt.dateI(r.due) })} value={r.amount} unit onChange={(v) => setRows(rows.map((x, k) => (k === i ? { ...x, amount: v ?? 0 } : x)))} /></div>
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
