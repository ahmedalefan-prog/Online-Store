"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, KV, Money, Notice, NumberField, Panel, Section, StripCard, TextField, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { QueryView } from "@/components/States";
import { useQuery, useRun } from "@/lib/data/provider";
import type { DayClose, DayPreview } from "@/lib/db/repositories/reports";
import { useQ, useSession } from "@/lib/session";

export function CloseDayScreen() {
  const { tr } = useSession();
  const res = useQuery(async (r) => {
    const preview = await r.reports.previewClose();
    const closed = preview.alreadyClosed ? await r.reports.getDayClose(preview.date) : null;
    const sum = await r.reports.homeSummary();
    const past = await r.reports.listDayCloses(6);
    return { preview, closed, newOrders: sum.newOrders, past };
  });
  return (
    <QueryView q={res} rows={4} skeleton={<Screen header={<DetailHeader title={tr("بستن حساب")} backHref="/" />}><div className="px-4 pt-3"><div className="h-64 animate-pulse rounded-xl bg-soft" role="status" aria-busy="true" aria-label={tr("در حال بارگذاری")} /></div></Screen>}>
      {(d) => <CloseDay preview={d.preview} closed={d.closed} newOrders={d.newOrders} past={d.past} />}
    </QueryView>
  );
}

function CloseDay({ preview, closed: closedRow, newOrders, past: pastRows }: { preview: DayPreview; closed: DayClose | null; newOrders: number; past: DayClose[] }) {
  const { tr, fmt } = useSession();
  const q = useQ();
  const run = useRun();
  const errorText = useErrorText();
  const f = preview.figures;
  const [counted, setCounted] = useState<number | null>(closedRow ? closedRow.countedCash : null);
  const [note, setNote] = useState(closedRow?.note ?? "");
  const [taken, setTaken] = useState<number | null>(closedRow ? closedRow.cashTakenOut : null);
  const [how, setHow] = useState(false);
  const [confirm, setConfirm] = useState(q.get("sheet") === "confirm");
  const [past, setPast] = useState(false);
  const [doneNow, setDoneNow] = useState<DayClose | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const closed = closedRow !== null;
  const expected = closedRow ? closedRow.expectedCash : preview.expectedCash;
  const opening = closedRow ? closedRow.openingCash : preview.openingCash;
  const diff = counted === null ? null : counted - expected;
  const diffWord = diff === null ? "" : diff === 0 ? tr("مطابق") : diff < 0 ? tr("کسری") : tr("اضافی");
  const needNote = diff !== null && diff !== 0 && !note.trim();
  const takenBad = counted !== null && (taken ?? 0) > counted;
  const reason = counted === null ? tr("مبلغ نقد شمارش‌شده را وارد کنید") : needNote ? tr("برای اختلاف، توضیح بنویسید") : takenBad ? tr("برداشت از نقد شمارش‌شده بیشتر است") : "";
  const nextOpening = (counted ?? 0) - (taken ?? 0);
  const multi = preview.from < preview.date && !closed;

  async function doClose() {
    if (busy) return;
    setBusy(true);
    setProblem("");
    const r = await run((x) => x.reports.closeDay({ counted: counted ?? 0, takenOut: taken ?? 0, note }));
    setBusy(false);
    if (!r.ok) { setConfirm(false); setProblem(errorText(r.error)); return; }
    setConfirm(false);
    setDoneNow(r.value);
  }

  if (doneNow) {
    const closedAt = fmt.timeAt(doneNow.closedAt);
    return (
      <Screen header={<DetailHeader title={tr("حساب بسته شد")} backHref="/" />}>
        <div className="space-y-3 px-4 py-10 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-green-soft text-green-text"><Icon name="check" size={30} /></span>
          <p className="text-base font-semibold">{tr("حساب {TODAY} بسته شد", { TODAY: fmt.dateI(preview.date) })}</p>
          <p className="text-muted">{tr("ساعت")} <bdi>{closedAt}</bdi><Sep />{diffWord || tr("مطابق")}</p>
          <div className="flex flex-col gap-2 pt-2">
            <Button icon="download" size="lg" href="/import-export">{tr("خروجی اکسل")}</Button>
            <Button href="/" variant="ghost">{tr("بازگشت به خانه")}</Button>
          </div>
        </div>
      </Screen>
    );
  }

  return (
    <Screen header={<DetailHeader title={tr("حساب {TODAY}", { TODAY: fmt.dateI(preview.date) })} sub={tr("{TODAY}، امروز", { TODAY: fmt.weekdayI(preview.date) })} backHref="/" />}
      bar={closed ? undefined : <div className="space-y-1">
        <Button full size="lg" disabled={!!reason} onClick={() => setConfirm(true)}>{tr("بستن حساب {TODAY}", { TODAY: fmt.dateI(preview.date) })}</Button>
        {reason ? <p className="text-center text-sm font-normal text-muted" role="status">{reason}</p> : null}
      </div>} barHeight="8.5rem">
      {closedRow ? <div className="px-4 pt-3"><Notice icon="lock">{tr("این حساب ساعت {closedAt} بسته شد؛ مقادیر ثابت‌اند.", { closedAt: fmt.timeAt(closedRow.closedAt) })}</Notice></div> : null}
      {multi ? <div className="px-4 pt-3"><Notice tone="warn">{tr("حساب روزهای قبل بسته نشده؛ ارقام از {from} تا امروز یکجا بسته می‌شود", { from: fmt.dateI(preview.from) })}</Notice></div> : null}
      {problem ? <div className="px-4 pt-3"><Notice tone="danger">{problem}</Notice></div> : null}

      <Section title={tr("فروش")}>
        <StripCard strip="green" pad="p-4">
          <KV k={tr("فروش ناخالص (پیش از تخفیف)")} v={<Money v={f.grossSales} />} />
          <KV k={tr("تخفیف‌ها")} v={<Money v={-f.discounts} />} />
          <KV k={tr("مرجوعی‌ها")} v={<Money v={-f.returns} />} />
          <div className="border-t border-line pt-2"><KV strong k={tr("فروش خالص")} v={<Money v={f.netSales} />} /></div>
          <KV k={tr("هزینهٔ ارسال (جدا)")} v={<Money v={f.deliveryFees} />} />
        </StripCard>
      </Section>

      <Section title={tr("دریافتی‌ها به تفکیک روش")}>
        <StripCard strip="green" pad="p-4">
          <KV k={tr("نقد")} v={<Money v={f.paymentsIn.cash} />} />
          <KV k={tr("کارت")} v={<Money v={f.paymentsIn.card} />} />
          <KV k={tr("انتقال")} v={<Money v={f.paymentsIn.transfer} />} />
          <div className="border-t border-line pt-2"><KV k={tr("بازپرداخت نقد")} v={<Money v={-f.cash.cashRefunds} />} /></div>
        </StripCard>
      </Section>

      <Section title={tr("هزینه‌ها")}>
        <Panel className="p-4">
          {f.expensesByCategory.map((e) => <KV key={e.category} k={e.category} v={<Money v={e.amount} />} />)}
          <div className={f.expensesByCategory.length ? "border-t border-line pt-2" : ""}><KV strong k={tr("جمع هزینه‌ها")} v={<Money v={f.expensesTotal} />} /></div>
        </Panel>
      </Section>

      <Section title={tr("سود")}>
        <Panel className="p-4"><KV k={tr("سود ناخالص")} v={<Money v={f.grossProfit} sensitive />} /><KV strong k={tr("سود خالص")} v={<Money v={f.netProfit} sensitive />} /></Panel>
      </Section>

      <Section title={tr("صندوق نقد")}>
        <Panel className="space-y-3 p-4">
          <KV k={tr("موجودی ابتدای روز")} v={<Money v={opening} />} />
          <KV strong k={tr("نقد مورد انتظار")} v={<Money v={expected} />} />
          <button type="button" aria-expanded={how} onClick={() => setHow(!how)} className="inline-flex min-h-11 items-center gap-1 font-semibold text-blue-text underline">{tr("چطور محاسبه شد؟")}</button>
          {how ? <p className="rounded-lg bg-surface p-3 text-sm leading-7">{tr("ابتدای روز + نقد دریافتی − بازپرداخت نقد − هزینهٔ نقد − پرداخت نقد به تأمین‌کننده")}<br /><bdi>{`${fmt.money(opening)} + ${fmt.money(f.cash.cashIn)} − ${fmt.money(f.cash.cashRefunds)} − ${fmt.money(f.cash.cashExpenses)} − ${fmt.money(f.cash.cashPaidToSuppliers)} + ${fmt.money(f.cash.cashFromSupplierReturns)} = ${fmt.money(expected)}`}</bdi></p> : null}
          <NumberField label={tr("نقد شمارش‌شده")} value={counted} onChange={setCounted} unit disabled={closed} />
          {diff !== null ? (
            <p className={`flex items-center gap-2 text-base font-semibold ${diff === 0 ? "" : "text-warn"}`} role="status">
              <Icon name={diff === 0 ? "check" : "alert"} size={20} />{diffWord}{diff !== 0 ? <><Sep /><Money v={Math.abs(diff)} /></> : null}
            </p>
          ) : null}
          {diff !== null && diff !== 0 ? <TextField label={tr("توضیح اختلاف (الزامی)")} value={note} onChange={setNote} disabled={closed} error={needNote ? tr("برای اختلاف، توضیح بنویسید") : ""} /> : null}
          <NumberField label={tr("برداشت نقد از صندوق")} value={taken} onChange={setTaken} unit disabled={closed} />
          <KV k={tr("موجودی ابتدای فردا")} v={<Money v={Math.max(0, nextOpening)} />} />
        </Panel>
      </Section>

      <Section><Notice icon="info">{tr("{newOrders} سفارش جدید هنوز تحویل نشده (بسته شدن حساب را مانع نمی‌شود)", { newOrders: fmt.id(newOrders) })}</Notice></Section>

      <Section>
        <button type="button" aria-expanded={past} onClick={() => setPast(!past)} className="inline-flex min-h-11 items-center gap-1 font-semibold text-blue-text underline">{tr("حساب‌های بسته‌شدهٔ قبلی")}</button>
        {past ? (
          <ul className="mt-2 divide-y divide-line overflow-hidden card">
            {pastRows.length === 0 ? <li className="px-3 py-3 text-sm text-muted">{tr("هنوز حسابی بسته نشده")}</li> : null}
            {pastRows.map((c) => {
              const d = c.countedCash - c.expectedCash;
              return <li key={c.date} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span><bdi>{fmt.dateI(c.date)}</bdi>{c.note ? tr("، {note}", { note: c.note }) : ""}</span><span className="font-semibold">{d === 0 ? tr("مطابق") : <>{d < 0 ? tr("کسری") : tr("اضافی")} <Money v={Math.abs(d)} /></>}</span></li>;
            })}
          </ul>
        ) : null}
      </Section>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title={tr("بستن حساب {TODAY}؟", { TODAY: fmt.dateI(preview.date) })}
        footer={<div className="flex gap-2"><Button full size="lg" loading={busy} onClick={() => void doClose()}>{tr("بستن حساب {TODAY}", { TODAY: fmt.dateI(preview.date) })}</Button><Button variant="secondary" size="lg" onClick={() => setConfirm(false)}>{tr("انصراف")}</Button></div>}>
        <p className="py-3">{diff === null || diff === 0 ? tr("نقد شمارش‌شده با نقد مورد انتظار مطابق است.") : <>{tr("اختلاف صندوق:")} {diffWord} <Money v={Math.abs(diff)} />{tr(". توضیح:")} {note || "—"}</>}  {tr("پس از بستن، مقادیر این روز ثابت می‌شود.")}</p>
      </Sheet>
    </Screen>
  );
}
