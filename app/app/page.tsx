"use client";
import Link from "next/link";
import { useState } from "react";
import { OrderRow } from "@/components/OrderBits";
import { Icon } from "@/components/Icon";
import { SalesChart } from "@/components/SalesChart";
import { Screen, TabHeader } from "@/components/Shell";
import { Badge, BigFigure, BigMoney, Button, Empty, Money, Notice, Panel, StripCard, Tag, Sep } from "@/components/ui";
import { dueRows } from "@/lib/data/orders";
import { lowVariants } from "@/lib/data/products";
import { salesSeries, type Range } from "@/lib/data/sales";
import { useData } from "@/lib/data/store";
import { DAY, HOME, SHOP } from "@/lib/fixtures/shop";
import { diffDays, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";

export default function HomePage() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const empty = state === "empty";
  const dayClosed = state === "day-closed" || data.dayClosedAt !== null;
  const lastBackup = state === "backup-overdue" ? SHOP.overdueBackup : data.lastBackup;
  const overdue = state === "backup-overdue";
  const days = diffDays(TODAY, SHOP.overdueBackup);
  const [range, setRange] = useState<Range>(q.get("range") === "30" ? "30" : q.get("range") === "today" ? "today" : "7");

  const newCount = data.orders.filter((o) => o.status === "new").length;
  const due = dueRows(data.orders).filter((r) => r.days <= 0);
  const lateCount = due.filter((r) => r.days < 0).length;
  const dueSum = due.reduce((s, r) => s + (r.amount - r.paid), 0);
  const lowCount = lowVariants(data.products).length;
  const latest = data.orders.slice(0, 3);

  const series = salesSeries(range);
  const delta = series.today - series.yesterday;
  const pct = Math.round((Math.abs(delta) / series.yesterday) * 100);
  const pts = series.points;
  const axis = (i: number) => (range === "today" ? fmt.time(pts[i].label) : fmt.dayMonth(pts[i].label));
  const axisEnd = range === "today" ? fmt.time(pts[pts.length - 1].label) : tr("امروز");
  const chartTitle = range === "today" ? tr("فروش امروز تا این ساعت") : range === "7" ? tr("فروش ۷ روز اخیر") : tr("فروش ۳۰ روز اخیر");
  const chartLabel = range === "today"
    ? tr("نمودار جمع فروش امروز از ساعت ۹ تا ۱۴:۳۰")
    : tr("نمودار فروش روزانه؛ امروز بالاتر از میانگین است");
  const ranges: { id: Range; label: string }[] = [{ id: "today", label: tr("امروز") }, { id: "7", label: tr("۷ روز") }, { id: "30", label: tr("۳۰ روز") }];

  return (
    <Screen header={<TabHeader title={t("home.title")} sub={fmt.dateLong(TODAY)} />} tab="home" fab fabWatch="home-actions">
      {overdue ? (
        <div className="px-4 pt-3">
          <Notice tone="warn" action={<Button size="sm" variant="secondary" href="/settings">{t("home.backupNow")}</Button>}>
            {t("home.backupOverdue", { days: fmt.id(days) })}
          </Notice>
        </div>
      ) : null}

      <section className="px-4 pt-3 text-center" aria-label={t("home.sales")}>
        <BigFigure caption={tr("فروش خالص امروز")}><BigMoney v={empty ? 0 : HOME.netSales} /></BigFigure>
        <p className="inline-flex items-center gap-1 text-xs text-muted">
          {t("home.profit")}<Sep /><Money v={empty ? 0 : HOME.grossProfit} sensitive />
        </p>
      </section>

      {empty ? (
        <Panel className="m-4">
          <Empty text={t("home.empty")} action={<><Button href="/products/new" variant="secondary">{t("home.addProduct")}</Button><Button href="/orders/new">{t("home.firstOrder")}</Button></>} />
        </Panel>
      ) : (
        <>
          <nav aria-label={tr("بازهٔ نمودار فروش")} className="mt-2 flex justify-center gap-1">
            {ranges.map((r) => (
              <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}
                className={`grid min-h-11 min-w-[72px] place-items-center border-b-[3px] px-2 text-sm ${range === r.id ? "border-ink font-semibold text-ink" : "border-transparent text-muted"}`}>
                {r.label}
              </button>
            ))}
          </nav>

          <div className="space-y-3 px-4 pt-1">
            <StripCard strip="green">
              <div className="flex items-center justify-between gap-2 px-4 pt-3">
                <h2 className="text-sm font-semibold">{chartTitle}</h2>
                {series.average > 0 ? <span className="text-xs text-muted">{tr("میانگین روزانه")} <Money v={series.average} /></span> : null}
              </div>
              <div className="pt-1"><SalesChart points={pts} average={series.average} label={chartLabel} /></div>
              <div dir="ltr" className="flex justify-between px-4 text-xs text-muted">
                <span dir="rtl">{axis(0)}</span><span dir="rtl">{axis(Math.floor((pts.length - 1) / 2))}</span><span dir="rtl">{axisEnd}</span>
              </div>
              <div className={`flex items-center gap-2 px-4 pt-2.5 pb-3.5 font-semibold ${delta >= 0 ? "text-green-text" : "text-orange-text"}`}>
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-on-fill ${delta >= 0 ? "bg-green" : "bg-orange"}`} aria-hidden="true"><Icon name={delta >= 0 ? "arrowUp" : "arrowDown"} size={14} /></span>
                <span><Money v={Math.abs(delta)} /> {delta >= 0 ? tr("بیشتر از دیروز") : tr("کمتر از دیروز")}</span>
                <small className="ms-auto text-xs font-normal text-muted"><bdi>{tr("{n}٪", { n: fmt.id(pct) })}</bdi></small>
              </div>
            </StripCard>

            {due.length > 0 ? (
              <StripCard strip="orange" href="/debts">
                <div className="px-4 pt-3.5 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Badge icon="coins" tone="orange" />
                    <span className="flex-1 font-semibold">{t("home.debts")}</span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </div>
                  <p className="fig mt-2 text-2xl"><BigMoney v={dueSum} /></p>
                  <p className="flex flex-wrap items-center gap-1 text-xs text-muted">
                    <span>{tr("{n} مورد", { n: fmt.id(due.length) })}</span>
                    {lateCount > 0 ? <><Sep /><span className="inline-flex items-center gap-1 font-semibold text-danger"><Icon name="alert" size={14} />{tr("{n} قسط معوق", { n: fmt.id(lateCount) })}</span></> : null}
                  </p>
                </div>
              </StripCard>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              {newCount > 0 ? (
                <StripCard href="/orders?status=new">
                  <div className="px-4 pt-3.5 pb-4">
                    <div className="flex items-center justify-between"><Badge icon="orders" tone="blue" /><Icon name="chevron" size={18} className="text-muted" /></div>
                    <p className="fig mt-2 text-2xl"><bdi>{fmt.id(newCount)}</bdi></p>
                    <p className="text-sm font-semibold">{tr("سفارش جدید")}</p>
                    <p className="text-xs text-muted">{tr("منتظر تحویل")}</p>
                  </div>
                </StripCard>
              ) : null}
              {lowCount > 0 ? (
                <StripCard strip="orange" href="/products?filter=low">
                  <div className="px-4 pt-3.5 pb-4">
                    <div className="flex items-center justify-between"><Badge icon="box" tone="orange" /><Icon name="chevron" size={18} className="text-muted" /></div>
                    <p className="fig mt-2 text-2xl"><bdi>{fmt.id(lowCount)}</bdi></p>
                    <p className="text-sm font-semibold">{t("home.low")}</p>
                    <p className="text-xs text-muted">{tr("زیر حد مجاز")}</p>
                  </div>
                </StripCard>
              ) : null}
            </div>
          </div>

          <div id="home-actions" className="grid grid-cols-2 gap-3 px-4 pt-4">
            <Button href="/orders/new" size="lg" icon="orders">{t("home.newOrder")}</Button>
            <Button href="/quick-sale" size="lg" variant="secondary" icon="bolt">{t("home.quickSale")}</Button>
          </div>

          <section className="card mx-4 mt-4" aria-label={t("home.lastOrders")}>
            <div className="flex items-center justify-between ps-4 pe-4 pt-1.5">
              <h2 className="font-semibold">{t("home.lastOrders")}</h2>
              <Link href="/orders" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-text">{t("c.seeAll")}</Link>
            </div>
            <div className="divide-y divide-line">
              {latest.map((o) => <OrderRow key={o.number} order={o} customer={data.customers.find((c) => c.id === o.customerId)} />)}
            </div>
          </section>
        </>
      )}

      <div className="px-4 pt-2">
        {dayClosed ? (
          <div className="pt-2"><Notice icon="check">{t("home.dayClosed", { time: fmt.time(DAY.closedAt) })}</Notice></div>
        ) : (
          <div className="flex items-center justify-between gap-3 py-1 text-xs text-muted">
            <span>{t("home.lastBackup", { date: fmt.date(lastBackup) })}</span>
            <Link href="/close-day" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">{t("home.closeDay")}</Link>
          </div>
        )}
        {dayClosed ? <p className="pt-2 text-center text-xs text-muted">{t("home.lastBackup", { date: fmt.date(lastBackup) })}</p> : null}
        {state === "yesterday-open" && !dayClosed ? <Tag tone="warn" icon="alert">{t("home.yesterdayOpen")}</Tag> : null}
      </div>
    </Screen>
  );
}
