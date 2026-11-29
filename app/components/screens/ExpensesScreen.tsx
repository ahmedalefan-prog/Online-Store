"use client";
import { useState } from "react";
import { DateField } from "@/components/DateField";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { BigFigure, BigMoney, Button, Chip, Empty, Money, Notice, NumberField, Panel, Section, Tag, TextField, Sep } from "@/components/ui";
import { useActions, useData } from "@/lib/data/store";
import { EXPENSE_CATEGORIES } from "@/lib/fixtures/expenses";
import { monthOf, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method } from "@/lib/types";

export function ExpensesScreen() {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const [period, setPeriod] = useState<"today" | "month">("month");
  const [open, setOpen] = useState(q.get("sheet") === "add");
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[1]);
  const [method, setMethod] = useState<Method>("cash");
  const [date, setDate] = useState(TODAY);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(state === "invalid");
  const [voidId, setVoidId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const all = state === "empty" ? [] : data.expenses;
  const month = monthOf(TODAY);
  const inMonth = all.filter((e) => monthOf(e.date) === month);
  const shown = (period === "today" ? inMonth.filter((e) => e.date === TODAY) : inMonth).filter(Boolean);
  const live = shown.filter((e) => !e.void);
  const total = live.reduce((s, e) => s + e.amount, 0);
  const byCat = EXPENSE_CATEGORIES.map((c) => ({ c, v: live.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0) }));
  const dates = [...new Set(shown.map((e) => e.date))].sort().reverse();
  const closed = state === "closed-day-note" || data.dayClosedAt !== null;
  const error = tried && !amount ? tr("مبلغ هزینه را وارد کنید") : "";

  function submit() {
    setTried(true);
    if (!amount) return;
    actions.addExpense({ date, category, amount, method, note });
    setOpen(false); setAmount(null); setNote(""); setTried(false);
    toast(tr("هزینه ثبت شد"));
  }

  return (
    <Screen header={<DetailHeader title={t("more.expenses")} backHref="/more" extra={<Button size="sm" icon="plus" onClick={() => setOpen(true)}>{tr("هزینهٔ جدید")}</Button>} />} bar={<Button full size="lg" icon="plus" onClick={() => setOpen(true)}>{tr("افزودن هزینه")}</Button>} barHeight="6.5rem">
      {closed ? <div className="px-4 pt-3"><Notice>{tr("ثبت جدید به فردا اضافه می‌شود؛ حساب امروز بسته شده است.")}</Notice></div> : null}
      <Section>
        <Panel className="px-4 py-4">
          <BigFigure caption={period === "month" ? `${fmt.monthName(month)} ${fmt.digits(1405)}` : tr("امروز، {TODAY}", { TODAY: fmt.date(TODAY) })}><BigMoney v={total} /></BigFigure>
        </Panel>
        <div className="mt-2 flex gap-2" role="group" aria-label={tr("دورهٔ گزارش")}>
          <Chip selected={period === "today"} onClick={() => setPeriod("today")}>{tr("امروز")}</Chip>
          <Chip selected={period === "month"} onClick={() => setPeriod("month")}>{tr("این ماه")}</Chip>
        </div>
      </Section>
      <Section title={tr("جمع هر دسته")}>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {byCat.map(({ c, v }) => <div key={c} className="min-w-28 shrink-0 card p-3"><p className="text-sm text-muted">{c}</p><p className="font-semibold"><Money v={v} /></p></div>)}
        </div>
      </Section>
      {shown.length === 0 ? (
        <Empty icon="wallet" text={tr("هنوز هزینه‌ای ثبت نشده")} action={<Button onClick={() => setOpen(true)}>{tr("افزودن هزینه")}</Button>} />
      ) : (
        dates.map((d) => (
          <Section key={d} title={tr("{d}، {d2}", { d: fmt.date(d), d2: fmt.weekday(d) })}>
            <ul className="divide-y divide-line overflow-hidden card">
              {shown.filter((e) => e.date === d).map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-3 py-2">
                  <div className={`min-w-0 flex-1 ${e.void ? "line-through text-muted" : ""}`}>
                    <p className="font-semibold">{e.category}<Sep /><Money v={e.amount} /></p>
                    <p className="text-sm text-muted">{e.note}<Sep />{t(`m.${e.method}` as Key)}</p>
                  </div>
                  {e.void ? <Tag tone="danger" icon="x">{tr("باطل: {void}", { void: e.void })}</Tag> : <Button size="sm" variant="ghost" onClick={() => setVoidId(e.id)}>{tr("ابطال {category}", { category: e.category })}</Button>}
                </li>
              ))}
            </ul>
          </Section>
        ))
      )}

      <Sheet open={open} onClose={() => { setOpen(false); setTried(false); }} title={tr("افزودن هزینه")} footer={<Button full size="lg" disabled={!amount} onClick={submit}>{tr("ثبت هزینه {amount}", { amount: fmt.money(amount ?? 0) })}</Button>}>
        <div className="space-y-4 pt-2">
          <NumberField label={tr("مبلغ")} value={amount} onChange={setAmount} unit error={error} />
          <div role="radiogroup" aria-label={tr("دستهٔ هزینه")} className="flex flex-wrap gap-2">{EXPENSE_CATEGORIES.map((c) => <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>{c}</Chip>)}</div>
          <div role="radiogroup" aria-label={tr("روش پرداخت")} className="flex flex-wrap gap-2">{(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}</div>
          <DateField label={tr("تاریخ")} value={date} onChange={(v) => setDate(v > TODAY ? TODAY : v)} />
          <TextField label={tr("یادداشت")} value={note} onChange={setNote} />
        </div>
      </Sheet>
      <Sheet open={!!voidId} onClose={() => setVoidId(null)} tone="danger" title={tr("ابطال هزینه")} footer={<Button variant="danger" full size="lg" disabled={!voidReason.trim()} onClick={() => { if (voidId) actions.voidExpense(voidId, voidReason); setVoidId(null); setVoidReason(""); toast(tr("هزینه باطل شد")); }}>{tr("ابطال هزینه")}</Button>}>
        <div className="pt-2"><TextField label={tr("دلیل ابطال (الزامی)")} value={voidReason} onChange={setVoidReason} /></div>
      </Sheet>
    </Screen>
  );
}
