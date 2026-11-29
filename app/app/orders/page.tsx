"use client";
import { useMemo, useState } from "react";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { OrderRow } from "@/components/OrderBits";
import { Screen } from "@/components/Shell";
import { Button, Empty, Segmented, Sep } from "@/components/ui";
import { payStatus } from "@/lib/data/orders";
import { useData } from "@/lib/data/store";
import { toLatinDigits } from "@/lib/format";
import type { Key } from "@/lib/i18n";
import { addDays, monthOf, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { Order, OrderStatus, PayStatus, Source } from "@/lib/types";

type Tab = "open" | "delivered" | "cancelled";
type Range = "today" | "week" | "month";
const PAYS: PayStatus[] = ["unpaid", "partial", "paid"];
const SOURCES: Source[] = ["whatsapp", "telegram", "walkin", "instagram"];
const RANGES: Range[] = ["today", "week", "month"];

/** Needs action: not yet delivered, or delivered/not-yet-delivered with money still owed. */
const isOpen = (o: Order) => o.status !== "cancelled" && (o.status === "new" || payStatus(o) !== "paid");

export default function OrdersPage() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const data = useData();
  const state = q.get("state");
  const qStatus = q.get("status");
  const qTab = q.get("tab") ?? (qStatus === "delivered" || qStatus === "cancelled" ? qStatus : "open");
  const [tab, setTab] = useState<Tab>(qTab === "delivered" || qTab === "cancelled" ? qTab : "open");
  const [delivery, setDelivery] = useState<"new" | "delivered" | null>(qStatus === "new" ? "new" : null);
  const [pay, setPay] = useState<PayStatus | null>(PAYS.find((p) => p === q.get("pay")) ?? null);
  const [source, setSource] = useState<Source | null>(SOURCES.find((s) => s === q.get("source")) ?? null);
  const [range, setRange] = useState<Range | null>(RANGES.find((r) => r === q.get("range")) ?? null);
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");

  // Everything except the tab, so the tab counts always match what the sheet and search leave.
  const base = useMemo(() => {
    if (state === "empty" || state === "no-results") return [];
    const needle = toLatinDigits(text).trim().toLowerCase();
    return data.orders.filter((o) => {
      if (delivery && o.status !== delivery) return false;
      if (pay && payStatus(o) !== pay) return false;
      if (source && o.source !== source) return false;
      if (range === "today" && o.date !== TODAY) return false;
      if (range === "week" && o.date < addDays(TODAY, -6)) return false;
      if (range === "month" && monthOf(o.date) !== monthOf(TODAY)) return false;
      if (needle) {
        const c = data.customers.find((x) => x.id === o.customerId);
        const hay = `${o.number} ${c?.name ?? ""} ${c?.phone ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [data, state, delivery, pay, source, range, text]);

  const counts = { open: base.filter(isOpen).length, delivered: base.filter((o) => o.status === "delivered").length, cancelled: base.filter((o) => o.status === "cancelled").length };
  const list = base.filter((o) => (tab === "open" ? isOpen(o) : o.status === (tab as OrderStatus)));

  const groups = useMemo(() => {
    const m = new Map<string, Order[]>();
    for (const o of list) m.set(o.date, [...(m.get(o.date) ?? []), o]);
    return [...m.entries()];
  }, [list]);

  const rangeLabel = (r: Range) => (r === "today" ? t("c.today") : r === "week" ? tr("{n} روز اخیر", { n: fmt.id(7) }) : tr("این ماه"));
  const filterGroups: FilterGroup[] = [
    { id: "delivery", label: tr("وضعیت تحویل"), value: delivery, onChange: (v) => setDelivery(v as typeof delivery), options: [{ value: "new", label: t("st.new") }, { value: "delivered", label: t("st.delivered") }] },
    { id: "pay", label: tr("وضعیت پرداخت"), value: pay, onChange: (v) => setPay(v as PayStatus | null), options: PAYS.map((p) => ({ value: p, label: t(`pay.${p}` as Key) })) },
    { id: "source", label: t("orders.source"), value: source, onChange: (v) => setSource(v as Source | null), options: SOURCES.map((s) => ({ value: s, label: t(`src.${s}` as Key) })) },
    { id: "range", label: t("orders.date"), value: range, onChange: (v) => setRange(v as Range | null), options: RANGES.map((r) => ({ value: r, label: rangeLabel(r) })) },
  ];
  const active = [delivery && t(`st.${delivery}` as Key), pay && t(`pay.${pay}` as Key), source && t(`src.${source}` as Key), range && rangeLabel(range)].filter(Boolean) as string[];
  const clearFilters = () => { setDelivery(null); setPay(null); setSource(null); setRange(null); };
  const clearAll = () => { clearFilters(); setText(""); setSearchOpen(false); };
  const narrowed = active.length > 0 || text.trim() !== "";

  return (
    <Screen
      header={<ListHeader title={t("orders.title")} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: t("orders.search") }} filter={{ count: active.length, onOpen: () => setSheet(true) }} />}
      tab="orders" fab>
      <div className="px-4 pt-3">
        <Segmented compact label={tr("نوع سفارش")} value={tab} onChange={setTab} options={[
          { value: "open", label: tr("باز"), count: counts.open },
          { value: "delivered", label: t("st.delivered"), count: counts.delivered },
          { value: "cancelled", label: t("st.cancelled"), count: counts.cancelled },
        ]} />
      </div>
      <ActiveFilters labels={active} onClear={clearFilters} />

      {list.length === 0 ? (
        state === "empty" || (!narrowed && state !== "no-results" && data.orders.length === 0) ? (
          <Empty icon="orders" text={t("orders.empty")} action={<Button href="/orders/new">{t("home.firstOrder")}</Button>} />
        ) : narrowed || state === "no-results" ? (
          <Empty icon="search" text={t("orders.noResults")} action={<Button variant="secondary" onClick={clearAll}>{t("c.clearFilters")}</Button>} />
        ) : (
          <Empty icon="check" text={tab === "open" ? tr("همهٔ سفارش‌ها تحویل و پرداخت شده است") : tr("سفارشی در این بخش نیست")} />
        )
      ) : (
        <div className="space-y-3 px-4 pt-3 pb-4">
          {groups.map(([date, rows]) => (
            <section key={date} aria-label={fmt.date(date)}>
              <h2 className="mb-1 px-1 text-xs font-semibold text-muted">
                {date === TODAY ? tr("{today}، ", { today: t("c.today") }) : ""}<bdi>{fmt.date(date)}</bdi><Sep />{fmt.weekday(date)}
              </h2>
              <div className="divide-y divide-line overflow-hidden card">
                {rows.map((o) => <OrderRow key={o.number} order={o} showAge={tab === "open"} customer={data.customers.find((c) => c.id === o.customerId)} />)}
              </div>
            </section>
          ))}
        </div>
      )}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} groups={filterGroups} resultCount={list.length} activeCount={active.length} onClear={clearFilters} />
    </Screen>
  );
}
