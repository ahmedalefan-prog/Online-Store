"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, KV, Money, Notice, NumberField, Panel, Section, TextField, Sep } from "@/components/ui";
import { useActions, useData } from "@/lib/data/store";
import { DAY } from "@/lib/fixtures/shop";
import { TODAY, YESTERDAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";

export function CloseDayScreen() {
  const { fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const [counted, setCounted] = useState<number | null>(state === "matched" || state === "closed" ? DAY.expectedCash : state === "difference-no-note" ? DAY.differenceNoNote : null);
  const [note, setNote] = useState("");
  const [taken, setTaken] = useState<number | null>(null);
  const [how, setHow] = useState(false);
  const [confirm, setConfirm] = useState(q.get("sheet") === "confirm");
  const [prev, setPrev] = useState(false);
  const [past, setPast] = useState(false);
  const [doneNow, setDoneNow] = useState(false);
  const [skipPrev, setSkipPrev] = useState(false);

  const closed = state === "closed" || data.dayClosedAt !== null;
  const diff = counted === null ? null : counted - DAY.expectedCash;
  const diffWord = diff === null ? "" : diff === 0 ? "مطابق" : diff < 0 ? "کسری" : "اضافی";
  const needNote = diff !== null && diff !== 0 && !note.trim();
  const reason = counted === null ? "مبلغ نقد شمارش‌شده را وارد کنید" : needNote ? "برای اختلاف، توضیح بنویسید" : "";
  const nextOpening = (counted ?? 0) - (taken ?? 0);
  const newOrders = data.orders.filter((o) => o.status === "new").length;
  const prevOpen = state === "previous-open" && !skipPrev;
  const closedAt = fmt.time(DAY.closedAt);

  function doClose() {
    actions.closeDay(counted ?? 0, note);
    setConfirm(false);
    setDoneNow(true);
  }

  if (doneNow) {
    return (
      <Screen header={<DetailHeader title="حساب بسته شد" backHref="/" />}>
        <div className="space-y-3 px-4 py-10 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent"><Icon name="check" size={30} /></span>
          <p className="text-lg font-bold">{`حساب ${fmt.date(TODAY)} بسته شد`}</p>
          <p className="text-muted">ساعت <bdi>{closedAt}</bdi><Sep />{diffWord || "مطابق"}</p>
          <div className="flex flex-col gap-2 pt-2">
            <Button icon="share" size="lg" onClick={() => toast("PDF گزارش روز آماده شد؛ ارسال با خود شماست")}>اشتراک‌گذاری PDF</Button>
            <Button icon="download" variant="secondary" size="lg" onClick={() => toast("فایل اکسل گزارش روز آماده شد")}>خروجی اکسل</Button>
            <Button href="/" variant="ghost">بازگشت به خانه</Button>
          </div>
        </div>
      </Screen>
    );
  }

  return (
    <Screen header={<DetailHeader title={`حساب ${fmt.date(TODAY)}`} sub={`${fmt.weekday(TODAY)}، امروز`} backHref="/" />}
      bar={closed ? undefined : <div className="space-y-1">
        <Button full size="lg" disabled={!!reason} onClick={() => setConfirm(true)}>{`بستن حساب ${fmt.date(TODAY)}`}</Button>
        {reason ? <p className="text-center text-sm font-medium text-muted" role="status">{reason}</p> : null}
      </div>} barHeight="8.5rem">
      {closed ? <div className="px-4 pt-3"><Notice icon="lock">{`این حساب ساعت ${closedAt} بسته شد؛ مقادیر ثابت‌اند.`}</Notice></div> : null}
      {prevOpen && !closed ? (
        <div className="px-4 pt-3">
          <Notice tone="warn" action={<span className="flex gap-1"><Button size="sm" variant="secondary" onClick={() => setPrev(true)}>{`بستن ${fmt.date(YESTERDAY)}`}</Button><Button size="sm" variant="ghost" onClick={() => setSkipPrev(true)}>بعداً</Button></span>}>حساب دیروز بسته نشده</Notice>
        </div>
      ) : null}

      <Section title="فروش">
        <Panel className="p-4">
          <KV k="فروش ناخالص (پیش از تخفیف)" v={<Money v={DAY.grossSales} />} />
          <KV k="تخفیف‌ها" v={<Money v={-DAY.discounts} />} />
          <KV k="مرجوعی‌ها" v={<Money v={-DAY.returns} />} />
          <div className="border-t border-line pt-2"><KV strong k="فروش خالص" v={<Money v={DAY.netSales} />} /></div>
          <KV k="هزینهٔ ارسال (جدا)" v={<Money v={DAY.deliveryFees} />} />
        </Panel>
      </Section>

      <Section title="دریافتی‌ها به تفکیک روش">
        <Panel className="p-4">
          <KV k="نقد" v={<Money v={DAY.inCash} />} />
          <KV k="کارت" v={<Money v={DAY.inCard} />} />
          <KV k="انتقال" v={<Money v={DAY.inTransfer} />} />
          <div className="border-t border-line pt-2"><KV k="بازپرداخت نقد" v={<Money v={-DAY.refundCash} />} /></div>
        </Panel>
      </Section>

      <Section title="هزینه‌ها">
        <Panel className="p-4"><KV k="حمل‌ونقل" v={<Money v={DAY.expenses} />} /><div className="border-t border-line pt-2"><KV strong k="جمع هزینه‌ها" v={<Money v={DAY.expenses} />} /></div></Panel>
      </Section>

      <Section title="سود">
        <Panel className="p-4"><KV k="سود ناخالص" v={<Money v={DAY.grossProfit} sensitive />} /><KV strong k="سود خالص" v={<Money v={DAY.netProfit} sensitive />} /></Panel>
      </Section>

      <Section title="صندوق نقد">
        <Panel className="space-y-3 p-4">
          <KV k="موجودی ابتدای روز" v={<Money v={DAY.openingCash} />} />
          <KV strong k="نقد مورد انتظار" v={<Money v={DAY.expectedCash} />} />
          <button type="button" aria-expanded={how} onClick={() => setHow(!how)} className="inline-flex min-h-11 items-center gap-1 font-bold text-accent underline">چطور محاسبه شد؟</button>
          {how ? <p className="rounded-lg bg-surface p-3 text-sm leading-7">ابتدای روز + نقد دریافتی − بازپرداخت نقد − هزینهٔ نقد − پرداخت نقد به تأمین‌کننده<br /><bdi>{`${fmt.money(DAY.openingCash)} + ${fmt.money(DAY.inCash)} − ${fmt.money(DAY.refundCash)} − ${fmt.money(DAY.expenses)} = ${fmt.money(DAY.expectedCash)}`}</bdi></p> : null}
          <NumberField label="نقد شمارش‌شده" value={counted} onChange={setCounted} unit disabled={closed} />
          {diff !== null ? (
            <p className={`flex items-center gap-2 text-lg font-bold ${diff === 0 ? "" : "text-warn"}`} role="status">
              <Icon name={diff === 0 ? "check" : "alert"} size={20} />{diffWord}{diff !== 0 ? <><Sep /><Money v={Math.abs(diff)} /></> : null}
            </p>
          ) : null}
          {diff !== null && diff !== 0 ? <TextField label="توضیح اختلاف (الزامی)" value={note} onChange={setNote} disabled={closed} error={needNote ? "برای اختلاف، توضیح بنویسید" : ""} /> : null}
          <NumberField label="برداشت نقد از صندوق" value={taken} onChange={setTaken} unit disabled={closed} />
          <KV k="موجودی ابتدای فردا" v={<Money v={Math.max(0, nextOpening)} />} />
        </Panel>
      </Section>

      <Section><Notice icon="info">{`${fmt.id(newOrders)} سفارش جدید هنوز تحویل نشده (بسته شدن حساب را مانع نمی‌شود)`}</Notice></Section>

      <Section>
        <button type="button" aria-expanded={past} onClick={() => setPast(!past)} className="inline-flex min-h-11 items-center gap-1 font-bold text-accent underline">حساب‌های بسته‌شدهٔ قبلی</button>
        {past ? (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {data.closes.slice(0, 6).map((c) => {
              const d = c.counted - c.expected;
              return <li key={c.date} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span><bdi>{fmt.date(c.date)}</bdi>{c.note ? `، ${c.note}` : ""}</span><span className="font-bold">{d === 0 ? "مطابق" : <>{d < 0 ? "کسری" : "اضافی"} <Money v={Math.abs(d)} /></>}</span></li>;
            })}
          </ul>
        ) : null}
      </Section>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title={`بستن حساب ${fmt.date(TODAY)}؟`}
        footer={<div className="flex gap-2"><Button full size="lg" onClick={doClose}>{`بستن حساب ${fmt.date(TODAY)}`}</Button><Button variant="secondary" size="lg" onClick={() => setConfirm(false)}>انصراف</Button></div>}>
        <p className="py-3">{diff === null || diff === 0 ? "نقد شمارش‌شده با نقد مورد انتظار مطابق است." : <>اختلاف صندوق: {diffWord} <Money v={Math.abs(diff)} />. توضیح: {note || "—"}</>} پس از بستن، مقادیر این روز ثابت می‌شود.</p>
      </Sheet>
      <Sheet open={prev} onClose={() => setPrev(false)} title={`بستن حساب ${fmt.date(YESTERDAY)}`}>
        <div className="space-y-3 py-3"><p>در نسخهٔ نهایی همین صفحه برای دیروز باز می‌شود.</p><Button onClick={() => { setPrev(false); setSkipPrev(true); toast(`حساب ${fmt.date(YESTERDAY)} بسته شد`); }}>{`بستن حساب ${fmt.date(YESTERDAY)}`}</Button></div>
      </Sheet>
    </Screen>
  );
}
