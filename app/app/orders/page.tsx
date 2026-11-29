"use client";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { OrderRow } from "@/components/OrderBits";
import { Screen, TabHeader } from "@/components/Shell";
import { Button, Chip, Empty, Sep } from "@/components/ui";
import { payStatus } from "@/lib/data/orders";
import { useData } from "@/lib/data/store";
import { toLatinDigits } from "@/lib/format";
import type { Key } from "@/lib/i18n";
import { TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import type { OrderStatus, PayStatus, Source } from "@/lib/types";

const STATUSES: OrderStatus[] = ["new", "delivered", "cancelled"];
const PAYS: PayStatus[] = ["unpaid", "partial", "paid"];
const SOURCES: Source[] = ["whatsapp", "telegram", "walkin", "instagram"];

export default function OrdersPage() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const data = useData();
  const state = q.get("state");
  const qStatus = q.get("status") as OrderStatus | null;
  const [status, setStatus] = useState<OrderStatus | null>(STATUSES.includes(qStatus as OrderStatus) ? qStatus : null);
  const [pay, setPay] = useState<PayStatus | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [today, setToday] = useState(false);
  const [text, setText] = useState("");

  const list = useMemo(() => {
    if (state === "empty" || state === "no-results") return [];
    const needle = toLatinDigits(text).trim().toLowerCase();
    return data.orders.filter((o) => {
      if (status && o.status !== status) return false;
      if (pay && payStatus(o) !== pay) return false;
      if (source && o.source !== source) return false;
      if (today && o.date !== TODAY) return false;
      if (needle) {
        const c = data.customers.find((x) => x.id === o.customerId);
        const hay = `${o.number} ${c?.name ?? ""} ${c?.phone ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [data, state, status, pay, source, today, text]);

  const groups = useMemo(() => {
    const m = new Map<string, typeof list>();
    for (const o of list) m.set(o.date, [...(m.get(o.date) ?? []), o]);
    return [...m.entries()];
  }, [list]);

  const filtered = !!(status || pay || source || today || text);
  const clear = () => { setStatus(null); setPay(null); setSource(null); setToday(false); setText(""); };

  return (
    <Screen header={<TabHeader title={t("orders.title")} />} tab="orders" fab>
      <div className="space-y-1 px-4 pt-3">
        <label htmlFor="order-search" className="sr-only">{t("c.search")}</label>
        <div className="relative">
          <Icon name="search" size={20} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" />
          <input id="order-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("orders.search")}
            className="block min-h-11 w-full rounded-lg border border-line bg-panel ps-10 pe-3 text-[15px] placeholder:text-muted" />
        </div>
      </div>
      <div role="group" aria-label={tr("فیلترها")} className="flex items-center gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
        {STATUSES.map((s) => <Chip key={s} selected={status === s} onClick={() => setStatus(status === s ? null : s)}>{t(`st.${s}` as Key)}</Chip>)}
        <span className="h-6 w-px shrink-0 bg-line" aria-hidden="true" />
        {PAYS.map((s) => <Chip key={s} selected={pay === s} onClick={() => setPay(pay === s ? null : s)}>{t(`pay.${s}` as Key)}</Chip>)}
        <span className="h-6 w-px shrink-0 bg-line" aria-hidden="true" />
        {SOURCES.map((s) => <Chip key={s} selected={source === s} onClick={() => setSource(source === s ? null : s)}>{t(`src.${s}` as Key)}</Chip>)}
        <span className="h-6 w-px shrink-0 bg-line" aria-hidden="true" />
        <Chip selected={today} icon="calendar" onClick={() => setToday(!today)}>{t("c.today")}</Chip>
      </div>

      {list.length === 0 ? (
        state === "empty" || (!filtered && state !== "no-results") ? (
          <Empty icon="orders" text={t("orders.empty")} action={<Button href="/orders/new">{t("home.firstOrder")}</Button>} />
        ) : (
          <Empty icon="search" text={t("orders.noResults")} action={<Button variant="secondary" onClick={clear}>{t("c.clearFilters")}</Button>} />
        )
      ) : (
        <div className="space-y-4 px-4 pb-4">
          {groups.map(([date, rows]) => (
            <section key={date} aria-label={fmt.date(date)}>
              <h2 className="mb-1 text-sm font-bold text-muted">
                {date === TODAY ? tr("{today}، ", { today: t("c.today") }) : ""}<bdi>{fmt.date(date)}</bdi><Sep />{fmt.weekday(date)}
              </h2>
              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
                {rows.map((o) => <OrderRow key={o.number} order={o} customer={data.customers.find((c) => c.id === o.customerId)} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </Screen>
  );
}
