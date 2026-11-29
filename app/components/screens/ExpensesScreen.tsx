"use client";
import { useState } from "react";
import { DateField } from "@/components/DateField";
import { Sheet } from "@/components/Sheet";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import type { ExpenseRow } from "@/lib/db/repositories/expenses";
import { BigFigure, BigMoney, Button, Chip, Empty, Segmented, Money, Notice, NumberField, Panel, Section, Tag, TextField, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { QueryView } from "@/components/States";
import { normText } from "@/lib/data/search";
import { useQuery, useRun } from "@/lib/data/provider";
import { isoToSolar, solarToIso, tehranDate } from "@/lib/domain/dates";
import { pad, parse } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method } from "@/lib/types";

export function ExpensesScreen() {
  const [period, setPeriod] = useState<"today" | "month">("month");
  const today = tehranDate(new Date());
  const [y, m] = parse(isoToSolar(today));
  const from = period === "today" ? today : solarToIso(`${y}/${pad(m)}/01`);
  // The month's expenses (incl. voided, newest first) and the category list; one bounded query per period.
  const res = useQuery(async (r) => ({
    list: await r.expenses.listExpenses({ from, to: today, includeVoid: true, limit: 1000 }),
    categories: await r.expenses.listExpenseCategories(),
    dayClosed: (await r.reports.homeSummary()).dayClosed,
  }), [from, today]);
  return <QueryView q={res} rows={4}>{(d) => <Expenses period={period} setPeriod={setPeriod} all={d.list} categories={d.categories.map((c) => c.name)} dayClosed={d.dayClosed} month={m} year={y} today={today} />}</QueryView>;
}

function Expenses({ period, setPeriod, all, categories, dayClosed, month, year, today }: { period: "today" | "month"; setPeriod: (p: "today" | "month") => void; all: ExpenseRow[]; categories: string[]; dayClosed: boolean; month: number; year: number; today: string }) {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const run = useRun();
  const errorText = useErrorText();
  const [open, setOpen] = useState(q.get("sheet") === "add");
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState(categories[1] ?? categories[0] ?? "");
  const [method, setMethod] = useState<Method>("cash");
  const [date, setDate] = useState(isoToSolar(today));
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  const [sheetF, setSheetF] = useState(q.get("sheet") === "filter");
  const [fCat, setFCat] = useState<string | null>(null);
  const [fMethod, setFMethod] = useState<Method | null>(null);
  const [voidId, setVoidId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const needle = normText(text);
  const shown = all.filter((e) => (!fCat || e.category === fCat) && (!fMethod || e.method === fMethod) && (!needle || normText(`${e.category} ${e.note}`).includes(needle)));
  const live = shown.filter((e) => !e.void);
  const total = live.reduce((s, e) => s + e.amount, 0);
  const byCat = categories.map((c) => ({ c, v: all.filter((e) => !e.void && e.category === c).reduce((s, e) => s + e.amount, 0) }));
  const inPeriod = all;
  const filterGroups: FilterGroup[] = [
    { id: "cat", label: tr("دستهٔ هزینه"), value: fCat, onChange: setFCat, options: categories.map((c) => ({ value: c, label: c })) },
    { id: "method", label: tr("روش پرداخت"), value: fMethod, onChange: (v) => setFMethod(v as Method | null), options: (["cash", "card", "transfer"] as Method[]).map((m) => ({ value: m, label: t(`m.${m}` as Key) })) },
  ];
  const active = [fCat, fMethod && t(`m.${fMethod}` as Key)].filter(Boolean) as string[];
  const clearFilters = () => { setFCat(null); setFMethod(null); };
  const dates = [...new Set(shown.map((e) => e.date))].sort().reverse();
  void inPeriod;
  const closed = dayClosed;
  const error = tried && !amount ? tr("مبلغ هزینه را وارد کنید") : serverError;

  async function submit() {
    setTried(true);
    if (!amount || !category) return;
    setBusy(true);
    setServerError("");
    const r = await run((x) => x.expenses.addExpense({ date: solarToIso(date), category, amount, method, note }));
    setBusy(false);
    if (!r.ok) { setServerError(errorText(r.error)); return; }
    setOpen(false); setAmount(null); setNote(""); setTried(false);
    toast(tr("هزینه ثبت شد"));
  }
  async function doVoid() {
    if (!voidId) return;
    setBusy(true);
    const r = await run((x) => x.expenses.voidExpense(voidId, voidReason));
    setBusy(false);
    if (!r.ok) { setServerError(errorText(r.error)); return; }
    setVoidId(null); setVoidReason("");
    toast(tr("هزینه باطل شد"));
  }

  return (
    <Screen header={<ListHeader title={t("more.expenses")} backHref="/more" add={{ label: tr("جدید"), name: tr("هزینهٔ جدید"), onClick: () => setOpen(true) }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("دسته یا یادداشت هزینه") }} filter={{ count: active.length, onOpen: () => setSheetF(true) }} />} bar={<Button full size="lg" icon="plus" onClick={() => setOpen(true)}>{tr("افزودن هزینه")}</Button>} barHeight="6.5rem">
      {closed ? <div className="px-4 pt-3"><Notice>{tr("ثبت جدید به فردا اضافه می‌شود؛ حساب امروز بسته شده است.")}</Notice></div> : null}
      <Section>
        <Panel className="px-4 py-4">
          <BigFigure caption={period === "month" ? `${fmt.monthName(month)} ${fmt.digits(year)}` : tr("امروز، {TODAY}", { TODAY: fmt.dateI(today) })}><BigMoney v={total} /></BigFigure>
        </Panel>
        <div className="mt-2"><Segmented compact label={tr("دورهٔ گزارش")} value={period} onChange={setPeriod} options={[{ value: "today", label: tr("امروز") }, { value: "month", label: tr("این ماه") }]} /></div>
      </Section>
      <ActiveFilters labels={active} onClear={clearFilters} />
      <Section title={tr("جمع هر دسته")}>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {byCat.map(({ c, v }) => <div key={c} className="min-w-28 shrink-0 card p-3"><p className="text-sm text-muted">{c}</p><p className="font-semibold"><Money v={v} /></p></div>)}
        </div>
      </Section>
      {shown.length === 0 && (active.length > 0 || needle) ? (
        <Empty icon="search" text={tr("هزینه‌ای پیدا نشد")} action={<Button variant="secondary" onClick={() => { clearFilters(); setText(""); setSearchOpen(false); }}>{tr("پاک کردن فیلترها")}</Button>} />
      ) : shown.length === 0 ? (
        <Empty icon="wallet" text={tr("هنوز هزینه‌ای ثبت نشده")} action={<Button onClick={() => setOpen(true)}>{tr("افزودن هزینه")}</Button>} />
      ) : (
        dates.map((d) => (
          <Section key={d} title={tr("{d}، {d2}", { d: fmt.dateI(d), d2: fmt.weekdayI(d) })}>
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

      <FilterSheet open={sheetF} onClose={() => setSheetF(false)} groups={filterGroups} resultCount={shown.length} activeCount={active.length} onClear={clearFilters} />
      <Sheet open={open} onClose={() => { setOpen(false); setTried(false); }} title={tr("افزودن هزینه")} footer={<Button full size="lg" loading={busy} disabled={!amount} onClick={() => void submit()}>{tr("ثبت هزینه {amount}", { amount: fmt.money(amount ?? 0) })}</Button>}>
        <div className="space-y-4 pt-2">
          <NumberField label={tr("مبلغ")} value={amount} onChange={setAmount} unit error={error} />
          {categories.length === 0 ? <TextField label={tr("دستهٔ هزینه")} value={category} onChange={setCategory} placeholder={tr("مثلاً: حمل‌ونقل")} /> : <div role="radiogroup" aria-label={tr("دستهٔ هزینه")} className="flex flex-wrap gap-2">{categories.map((c) => <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>{c}</Chip>)}</div>}
          <div role="radiogroup" aria-label={tr("روش پرداخت")} className="flex flex-wrap gap-2">{(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}</div>
          <DateField label={tr("تاریخ")} value={date} onChange={(v) => setDate(solarToIso(v) > today ? isoToSolar(today) : v)} />
          <TextField label={tr("یادداشت")} value={note} onChange={setNote} />
        </div>
      </Sheet>
      <Sheet open={!!voidId} onClose={() => setVoidId(null)} tone="danger" title={tr("ابطال هزینه")} footer={<Button variant="danger" full size="lg" loading={busy} disabled={!voidReason.trim()} onClick={() => void doVoid()}>{tr("ابطال هزینه")}</Button>}>
        <div className="pt-2"><TextField label={tr("دلیل ابطال (الزامی)")} value={voidReason} onChange={setVoidReason} error={serverError} /></div>
      </Sheet>
    </Screen>
  );
}
