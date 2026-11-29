"use client";
// S27 Reports: sales, profit (privacy), payments by method, top products, source, stock value (privacy), debts.
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { SalesChart } from "@/components/SalesChart";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { BigFigure, BigMoney, Button, InfoCard, KV, Money, Notice, Section, Segmented, Sep, StripCard } from "@/components/ui";
import { useQuery } from "@/lib/data/provider";
import type { Report, ReportRange } from "@/lib/db/repositories/reports";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method } from "@/lib/types";

const METHODS: Method[] = ["cash", "card", "transfer"];

function Bar({ share, tone = "green" }: { share: number; tone?: "green" | "blue" }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-soft" aria-hidden="true">
      <span className={`block h-full rounded-full ${tone === "green" ? "bg-green-line" : "bg-blue"}`} style={{ width: `${Math.max(2, Math.round(share * 100))}%` }} />
    </span>
  );
}

export function ReportsScreen() {
  const { tr, fmt, privacy } = useSession();
  const q = useQ();
  const [range, setRange] = useState<ReportRange>(q.get("range") === "week" ? "week" : q.get("range") === "month" ? "month" : "day");
  const res = useQuery((r) => r.reports.report(range), [range]);
  const series = useQuery((r) => r.reports.salesSeries(range === "day" ? "today" : range === "week" ? "7" : "30"), [range]);
  return (
    <Screen header={<DetailHeader title={tr("گزارش‌ها")} backHref="/more" extra={<Button size="sm" variant="ghost" icon="download" href="/import-export?tab=export">{tr("خروجی اکسل")}</Button>} />}>
      <Section>
        <Segmented label={tr("بازهٔ گزارش")} value={range} onChange={setRange} options={[{ value: "day", label: tr("امروز") }, { value: "week", label: tr("{n} روز", { n: fmt.id(7) }) }, { value: "month", label: tr("{n} روز", { n: fmt.id(30) }) }]} />
      </Section>
      {privacy ? <div className="px-4 pb-1"><Notice icon="lock">{tr("سود و ارزش موجودی در حالت حریم خصوصی پنهان است.")}</Notice></div> : null}
      <QueryView q={res} rows={4}>{(rep) => <Body range={range} rep={rep} points={series.data?.points ?? null} average={series.data?.average ?? 0} />}</QueryView>
    </Screen>
  );
}

function Body({ range, rep, points, average }: { range: ReportRange; rep: Report; points: { label: string; v: number | null }[] | null; average: number }) {
  const { tr, t, fmt, privacy } = useSession();
  const [by, setBy] = useState<"qty" | "revenue">("qty");
  const f = rep.figures;
  const total = f.netSales;
  const profit = f.grossProfit;
  const split = f.paymentsIn;
  const splitSum = split.cash + split.card + split.transfer || 1;
  const top = by === "qty" ? rep.topByQty : rep.topByRevenue;
  const topMax = Math.max(...top.map((r) => r[by]), 1);
  const rangeLabel = range === "day" ? tr("امروز، {d}", { d: fmt.dateI(rep.to) }) : range === "week" ? tr("{n} روز اخیر", { n: fmt.id(7) }) : tr("{n} روز اخیر", { n: fmt.id(30) });
  return (
    <>
      {total === 0 && f.salesCount === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-soft text-muted"><Icon name="chart" size={28} /></span>
          <p className="text-base font-semibold">{tr("در این بازه فروشی ثبت نشده")}</p>
          <Button href="/quick-sale" icon="bolt">{tr("فروش سریع")}</Button>
        </div>
      ) : (
        <>
          <Section>
            <StripCard strip="green" pad="px-4 pt-3 pb-3">
              <BigFigure caption={tr("فروش خالص، {range}", { range: rangeLabel })}><BigMoney v={total} /></BigFigure>
              <div className="mt-3">
                {points && points.length > 1 ? <SalesChart points={points} average={range === "day" ? 0 : average} label={tr("نمودار فروش، {range}", { range: rangeLabel })} /> : <div className="h-40 animate-pulse bg-soft" role="status" aria-busy="true" aria-label={tr("در حال بارگذاری")} />}
              </div>
              {range !== "day" ? <p className="mt-1 text-center text-xs text-muted">{tr("میانگین روزانه")} <Money v={average} /><Sep />{tr("{n} روز کاری", { n: fmt.id(rep.openDays) })}</p> : <p className="mt-1 text-center text-xs text-muted">{tr("جمع فروش تا هر ساعت")}</p>}
            </StripCard>
          </Section>

          <Section>
            <div className="grid grid-cols-2 gap-2">
              <div className="card px-3 py-3"><BigFigure size="big" caption={tr("سود ناخالص")}><BigMoney v={profit} sensitive className="text-base" /></BigFigure></div>
              <div className="card px-3 py-3"><BigFigure size="big" caption={tr("حاشیهٔ سود")}>{privacy ? <span aria-label={tr("مخفی")}>••••</span> : <bdi>{fmt.id(total > 0 ? Math.round((profit / total) * 100) : 0)}{tr("٪")}</bdi>}</BigFigure></div>
            </div>
          </Section>

          <Section>
            <InfoCard title={tr("پرداخت‌ها به تفکیک روش")} meta={rangeLabel}>
              <ul className="space-y-3 pt-1">
                {METHODS.map((m) => (
                  <li key={m} className="space-y-1">
                    <div className="flex items-center justify-between text-sm"><span>{t(`m.${m}` as Key)}<Sep /><bdi className="text-muted">{fmt.id(Math.round((split[m] / splitSum) * 100))}{tr("٪")}</bdi></span><span className="font-semibold"><Money v={split[m]} /></span></div>
                    <Bar share={split[m] / splitSum} />
                  </li>
                ))}
              </ul>
            </InfoCard>
          </Section>

          <Section>
            <InfoCard title={tr("پرفروش‌ترین محصولات")} meta={rangeLabel}>
              <div className="pb-3"><Segmented label={tr("مرتب‌سازی")} value={by} onChange={setBy} options={[{ value: "qty", label: tr("بر اساس تعداد") }, { value: "revenue", label: tr("بر اساس مبلغ") }]} /></div>
              {top.length === 0 ? <p className="py-4 text-center text-sm text-muted">{tr("در این بازه کالایی فروخته نشده")}</p> : (
                <ol className="space-y-3">
                  {top.map((r, i) => (
                    <li key={r.productId} className="space-y-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-semibold" aria-hidden="true"><bdi>{fmt.id(i + 1)}</bdi></span>
                        <Link href={`/products/view/?id=${r.productId}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">{r.name}</Link>
                        <span className="shrink-0 font-semibold">{by === "qty" ? t("c.piece", { n: fmt.id(r.qty) }) : <Money v={r.revenue} />}</span>
                      </div>
                      <Bar share={Math.max(0, r[by]) / topMax} tone="blue" />
                    </li>
                  ))}
                </ol>
              )}
            </InfoCard>
          </Section>

          <Section>
            <InfoCard title={tr("فروش بر اساس منبع سفارش")} meta={rangeLabel}>
              {rep.bySource.length === 0 ? <p className="py-3 text-center text-sm text-muted">{tr("در این بازه سفارشی نیست")}</p> : (
                <ul className="divide-y divide-line">
                  {rep.bySource.map((s) => <li key={s.source}><KV k={t(`src.${s.source}` as Key)} v={tr("{n} سفارش", { n: fmt.id(s.count) })} /></li>)}
                </ul>
              )}
            </InfoCard>
          </Section>
        </>
      )}

      <Section>
        <InfoCard title={tr("موجودی و بدهی‌ها")} meta={tr("لحظهٔ اکنون")}>
          <KV k={tr("تعداد کالا در قفسه")} v={t("c.piece", { n: fmt.id(rep.stock.qty) })} />
          <KV k={tr("ارزش موجودی به قیمت خرید")} v={<Money v={rep.stock.valueAtCost} sensitive />} />
          <KV k={tr("بدهی مشتریان")} v={<Link href="/customers?filter=debt" className="inline-flex min-h-11 items-center gap-1 text-blue-text underline"><Money v={rep.debtOutstanding} /></Link>} />
        </InfoCard>
      </Section>
    </>
  );
}
