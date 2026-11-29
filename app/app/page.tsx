"use client";
import Link from "next/link";
import { useState } from "react";
import { OrderRow } from "@/components/OrderBits";
import { Icon } from "@/components/Icon";
import { SalesChart } from "@/components/SalesChart";
import { Screen, TabHeader } from "@/components/Shell";
import { QueryView, Skeleton } from "@/components/States";
import { Badge, BigFigure, BigMoney, Button, Empty, Money, Notice, Panel, StripCard, Sep } from "@/components/ui";
import { useQuery } from "@/lib/data/provider";
import { diffDaysIso, tehranDate } from "@/lib/domain/dates";
import { useQ, useSession } from "@/lib/session";

type Range = "today" | "7" | "30";

export default function HomePage() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const [range, setRange] = useState<Range>(q.get("range") === "30" ? "30" : q.get("range") === "today" ? "today" : "7");

  const main = useQuery(async (r) => {
    const sum = await r.reports.homeSummary();
    const latest = await r.orders.listOrders({ limit: 3 });
    const products = await r.catalog.listProducts({ limit: 1 });
    const close = sum.dayClosed ? await r.reports.getDayClose(sum.date) : null;
    return { sum, latest, hasData: products.length > 0 || latest.length > 0, closedAt: close?.closedAt ?? null };
  });
  const series = useQuery((r) => r.reports.salesSeries(range), [range]);

  const ranges: { id: Range; label: string }[] = [{ id: "today", label: tr("امروز") }, { id: "7", label: tr("۷ روز") }, { id: "30", label: tr("۳۰ روز") }];

  return (
    <Screen header={<TabHeader title={t("home.title")} sub={main.data ? fmt.dateLongI(main.data.sum.date) : undefined} />} tab="home" fab fabWatch="home-actions">
      <QueryView q={main} rows={3} skeleton={<div className="space-y-3"><Skeleton rows={2} /><Skeleton rows={3} /></div>}>
        {({ sum, latest, hasData, closedAt }) => {
          const due = { count: sum.overdue.count + sum.dueToday.count, total: sum.overdue.total + sum.dueToday.total };
          const lastBackupDay = sum.lastBackupAt ? tehranDate(sum.lastBackupAt) : null;
          const backupDays = lastBackupDay ? diffDaysIso(sum.date, lastBackupDay) : null;
          return (
            <>
              {sum.backupOverdue ? (
                <div className="px-4 pt-3">
                  <Notice tone="warn" action={<Button size="sm" variant="secondary" href="/settings">{t("home.backupNow")}</Button>}>
                    {backupDays === null ? tr("هنوز پشتیبان نگرفته‌اید") : t("home.backupOverdue", { days: fmt.id(backupDays) })}
                  </Notice>
                </div>
              ) : null}

              <section className="px-4 pt-3 text-center" aria-label={t("home.sales")}>
                <BigFigure caption={tr("فروش خالص امروز")}><BigMoney v={sum.netSales} /></BigFigure>
                <p className="inline-flex items-center gap-1 text-xs text-muted">
                  {t("home.profit")}<Sep /><Money v={sum.grossProfit} sensitive />
                </p>
              </section>

              {!hasData ? (
                <Panel className="m-4">
                  <Empty text={t("home.empty")} action={<><Button href="/products/new" variant="secondary">{t("home.addProduct")}</Button><Button href="/orders/new">{t("home.firstOrder")}</Button></>} />
                </Panel>
              ) : (
                <>
                  <nav aria-label={tr("بازهٔ نمودار فروش")} className="mt-2 flex justify-center gap-1">
                    {ranges.map((rg) => (
                      <button key={rg.id} type="button" aria-pressed={range === rg.id} onClick={() => setRange(rg.id)}
                        className={`grid min-h-11 min-w-[72px] place-items-center border-b-[3px] px-2 text-sm ${range === rg.id ? "border-ink font-semibold text-ink" : "border-transparent text-muted"}`}>
                        {rg.label}
                      </button>
                    ))}
                  </nav>

                  <div className="space-y-3 px-4 pt-1">
                    <StripCard strip="green">
                      <QueryView q={series} skeleton={<div className="h-48 animate-pulse bg-soft" role="status" aria-busy="true" aria-label={tr("در حال بارگذاری")} />}>
                        {(s) => {
                          const pts = s.points;
                          const delta = s.today - s.yesterday;
                          const pct = s.yesterday > 0 ? Math.round((Math.abs(delta) / s.yesterday) * 100) : null;
                          const axis = (i: number) => (range === "today" ? fmt.time(pts[i].label) : fmt.dayMonthI(pts[i].label));
                          const axisEnd = range === "today" ? fmt.time(pts[pts.length - 1].label) : tr("امروز");
                          const chartTitle = range === "today" ? tr("فروش امروز تا این ساعت") : range === "7" ? tr("فروش ۷ روز اخیر") : tr("فروش ۳۰ روز اخیر");
                          const chartLabel = range === "today"
                            ? tr("نمودار جمع فروش امروز از ساعت {from} تا {to}", { from: fmt.time(pts[0].label), to: fmt.time(pts[pts.length - 1].label) })
                            : tr("نمودار فروش روزانه؛ روزهای بدون فروش خالی می‌مانند");
                          return (
                            <>
                              <div className="flex items-center justify-between gap-2 px-4 pt-3">
                                <h2 className="text-sm font-semibold">{chartTitle}</h2>
                                {s.average > 0 ? <span className="text-xs text-muted">{tr("میانگین روزانه")} <Money v={s.average} /></span> : null}
                              </div>
                              <div className="pt-1"><SalesChart points={pts} average={s.average} label={chartLabel} /></div>
                              <div dir="ltr" className="flex justify-between px-4 text-xs text-muted">
                                <span dir="rtl">{axis(0)}</span><span dir="rtl">{axis(Math.floor((pts.length - 1) / 2))}</span><span dir="rtl">{axisEnd}</span>
                              </div>
                              <div className={`flex items-center gap-2 px-4 pt-2.5 pb-3.5 font-semibold ${delta >= 0 ? "text-green-text" : "text-orange-text"}`}>
                                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-on-fill ${delta >= 0 ? "bg-green" : "bg-orange"}`} aria-hidden="true"><Icon name={delta >= 0 ? "arrowUp" : "arrowDown"} size={14} /></span>
                                <span><Money v={Math.abs(delta)} /> {delta >= 0 ? tr("بیشتر از دیروز") : tr("کمتر از دیروز")}</span>
                                {pct !== null ? <small className="ms-auto text-xs font-normal text-muted"><bdi>{tr("{n}٪", { n: fmt.id(pct) })}</bdi></small> : null}
                              </div>
                            </>
                          );
                        }}
                      </QueryView>
                    </StripCard>

                    {due.count > 0 ? (
                      <StripCard strip="orange" href="/debts">
                        <div className="px-4 pt-3.5 pb-4">
                          <div className="flex items-center gap-2.5">
                            <Badge icon="coins" tone="orange" />
                            <span className="flex-1 font-semibold">{t("home.debts")}</span>
                            <Icon name="chevron" size={18} className="text-muted" />
                          </div>
                          <p className="fig mt-2 text-2xl"><BigMoney v={due.total} /></p>
                          <p className="flex flex-wrap items-center gap-1 text-xs text-muted">
                            <span>{tr("{n} مورد", { n: fmt.id(due.count) })}</span>
                            {sum.overdue.count > 0 ? <><Sep /><span className="inline-flex items-center gap-1 font-semibold text-danger"><Icon name="alert" size={14} />{tr("{n} قسط معوق", { n: fmt.id(sum.overdue.count) })}</span></> : null}
                          </p>
                        </div>
                      </StripCard>
                    ) : null}

                    <div className="grid grid-cols-2 gap-3">
                      {sum.newOrders > 0 ? (
                        <StripCard href="/orders?status=new">
                          <div className="px-4 pt-3.5 pb-4">
                            <div className="flex items-center justify-between"><Badge icon="orders" tone="blue" /><Icon name="chevron" size={18} className="text-muted" /></div>
                            <p className="fig mt-2 text-2xl"><bdi>{fmt.id(sum.newOrders)}</bdi></p>
                            <p className="text-sm font-semibold">{tr("سفارش جدید")}</p>
                            <p className="text-xs text-muted">{tr("منتظر تحویل")}</p>
                          </div>
                        </StripCard>
                      ) : null}
                      {sum.lowStock > 0 ? (
                        <StripCard strip="orange" href="/products?filter=low">
                          <div className="px-4 pt-3.5 pb-4">
                            <div className="flex items-center justify-between"><Badge icon="box" tone="orange" /><Icon name="chevron" size={18} className="text-muted" /></div>
                            <p className="fig mt-2 text-2xl"><bdi>{fmt.id(sum.lowStock)}</bdi></p>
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
                      {latest.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted">{tr("هنوز سفارشی ثبت نشده")}</p> : latest.map((o) => <OrderRow key={o.number} order={o} />)}
                    </div>
                  </section>
                </>
              )}

              <div className="px-4 pt-2">
                {sum.dayClosed ? (
                  <div className="pt-2"><Notice icon="check">{t("home.dayClosed", { time: closedAt ? fmt.timeAt(closedAt) : "" })}</Notice></div>
                ) : (
                  <div className="flex items-center justify-between gap-3 py-1 text-xs text-muted">
                    <span>{lastBackupDay ? t("home.lastBackup", { date: fmt.dateI(lastBackupDay) }) : tr("هنوز پشتیبان نگرفته‌اید")}</span>
                    <Link href="/close-day" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">{t("home.closeDay")}</Link>
                  </div>
                )}
                {sum.dayClosed ? <p className="pt-2 text-center text-xs text-muted">{lastBackupDay ? t("home.lastBackup", { date: fmt.dateI(lastBackupDay) }) : tr("هنوز پشتیبان نگرفته‌اید")}</p> : null}
              </div>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
