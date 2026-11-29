"use client";
import Link from "next/link";
import { useState } from "react";
import { OrderRow } from "@/components/OrderBits";
import { Icon } from "@/components/Icon";
import { Screen, TabHeader } from "@/components/Shell";
import { Button, Empty, Money, Notice, Panel, Section, Tag, Sep } from "@/components/ui";
import { dueRows } from "@/lib/data/orders";
import { lowVariants } from "@/lib/data/products";
import { useActions, useData } from "@/lib/data/store";
import { DAY, HOME, SHOP } from "@/lib/fixtures/shop";
import { diffDays, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";

export default function HomePage() {
  const { t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const [backedUp, setBackedUp] = useState(false);
  const empty = state === "empty";
  const dayClosed = state === "day-closed" || data.dayClosedAt !== null;
  const lastBackup = state === "backup-overdue" && !backedUp ? SHOP.overdueBackup : data.lastBackup;
  const overdue = state === "backup-overdue" && !backedUp;
  const days = diffDays(TODAY, SHOP.overdueBackup);

  const newCount = data.orders.filter((o) => o.status === "new").length;
  const due = dueRows(data.orders).filter((r) => r.days <= 0);
  const dueSum = due.reduce((s, r) => s + (r.amount - r.paid), 0);
  const lowCount = lowVariants(data.products).length;
  const latest = data.orders.slice(0, 3);

  return (
    <Screen header={<TabHeader title={t("home.title")} />} tab="home" fab>
      {overdue ? (
        <div className="px-4 pt-3">
          <Notice tone="warn" icon="cloud" action={<Button size="sm" variant="secondary" onClick={() => { actions.backupDone(); setBackedUp(true); toast("پشتیبان‌گیری انجام شد"); }}>{t("home.backupNow")}</Button>}>
            {t("home.backupOverdue", { days: fmt.id(days) })}
          </Notice>
        </div>
      ) : null}

      <Section>
        <Panel className="p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-bold text-muted">{t("home.sales")}</p>
              <p className="mt-1 text-3xl font-bold leading-tight"><Money v={empty ? 0 : HOME.netSales} /></p>
            </div>
            <div className="min-w-0 text-end">
              <p className="text-sm font-bold text-muted">{t("home.profit")}</p>
              <p className="mt-1 text-xl font-bold leading-tight"><Money v={empty ? 0 : HOME.grossProfit} sensitive /></p>
            </div>
          </div>
          <p className="mt-3 text-sm text-muted">
            {t("home.sub", { sales: fmt.id(empty ? 0 : HOME.salesCount), orders: fmt.id(empty ? 0 : HOME.registeredToday) })}<Sep /><bdi>{fmt.dateLong(TODAY)}</bdi>
          </p>
        </Panel>
      </Section>

      {empty ? (
        <Panel className="mx-4">
          <Empty text={t("home.empty")} action={<><Button href="/products/new" variant="secondary">{t("home.addProduct")}</Button><Button href="/orders/new">{t("home.firstOrder")}</Button></>} />
        </Panel>
      ) : (
        <>
          <Section className="space-y-2">
            {newCount > 0 ? <AttentionCard href="/orders?status=new" icon="orders" title={t("home.newOrders")} value={fmt.id(newCount)} /> : null}
            {due.length > 0 ? <AttentionCard href="/debts" icon="coins" tone="warn" title={t("home.debts")} value={t("home.debtsSub", { n: fmt.id(due.length), sum: fmt.money(dueSum) })} /> : null}
            {lowCount > 0 ? <AttentionCard href="/products?filter=low" icon="alert" tone="warn" title={t("home.low")} value={t("home.lowSub", { n: fmt.id(lowCount) })} /> : null}
          </Section>

          <Section>
            <div className="grid grid-cols-2 gap-3">
              <Button href="/orders/new" size="lg" icon="orders">{t("home.newOrder")}</Button>
              <Button href="/quick-sale" size="lg" variant="secondary" icon="bolt">{t("home.quickSale")}</Button>
            </div>
          </Section>

          <Section title={t("home.lastOrders")} action={<Link href="/orders" className="inline-flex min-h-11 items-center text-sm font-bold text-accent">{t("c.seeAll")}</Link>}>
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {latest.map((o) => <OrderRow key={o.number} order={o} customer={data.customers.find((c) => c.id === o.customerId)} />)}
            </div>
          </Section>
        </>
      )}

      <Section className="space-y-2">
        {dayClosed ? (
          <Notice icon="check">{t("home.dayClosed", { time: fmt.time(DAY.closedAt) })}</Notice>
        ) : (
          <>
            <Link href="/close-day" className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-line bg-panel px-4 font-bold hover:bg-soft active:bg-line">
              <span className="flex items-center gap-2"><Icon name="wallet" className="text-muted" />{t("home.closeDay")}</span>
              <Icon name="chevron" size={18} className="text-muted" />
            </Link>
            {state === "yesterday-open" ? <Tag tone="warn" icon="alert">{t("home.yesterdayOpen")}</Tag> : null}
          </>
        )}
        <p className="pt-1 text-center text-sm text-muted">{t("home.lastBackup", { date: fmt.date(lastBackup) })}</p>
      </Section>
    </Screen>
  );
}

function AttentionCard({ href, icon, title, value, tone }: { href: string; icon: string; title: string; value: string; tone?: "warn" }) {
  return (
    <Link href={href} className={`flex min-h-14 items-center gap-3 rounded-xl border bg-panel px-4 py-2 hover:bg-soft active:bg-line ${tone === "warn" ? "border-warn" : "border-line"}`}>
      <span className={`flex size-10 items-center justify-center rounded-full ${tone === "warn" ? "bg-warn-soft text-warn" : "bg-soft text-muted"}`}><Icon name={icon} size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-muted"><bdi>{value}</bdi></span>
      </span>
      <Icon name="chevron" size={18} className="text-muted" />
    </Link>
  );
}
