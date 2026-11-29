"use client";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Screen, TabHeader } from "@/components/Shell";
import { Divided, Row, Section } from "@/components/ui";
import { dueRows } from "@/lib/data/orders";
import { lowVariants } from "@/lib/data/products";
import { useData } from "@/lib/data/store";
import { CUSTOMER_COUNT, SHOP } from "@/lib/fixtures/shop";
import { diffDays, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";

export default function MorePage() {
  const { tr, t, fmt, privacy, setDemoOpen } = useSession();
  const q = useQ();
  const data = useData();
  const overdue = q.get("state") === "backup-overdue";
  const due = dueRows(data.orders).filter((r) => r.days <= 0).length;
  const low = lowVariants(data.products).length;
  const days = diffDays(TODAY, overdue ? SHOP.overdueBackup : data.lastBackup);
  return (
    <Screen header={<TabHeader title={t("more.title")} />} tab="more">
      <Section title={t("more.sales")}>
        <Divided>
          <Row href="/customers" icon="user" end={<bdi>{fmt.id(CUSTOMER_COUNT)}</bdi>}>{t("more.customers")}</Row>
          <Row href="/debts" icon="coins" end={tr("{due} قسط", { due: fmt.id(due) })}>{t("more.debts")}</Row>
        </Divided>
      </Section>
      <Section title={t("more.stock")}>
        <Divided>
          <Row href="/categories" icon="tag">{t("more.categories")}</Row>
          <Row href="/products?filter=low" icon="alert" end={<bdi>{fmt.id(low)}</bdi>}>{t("more.low")}</Row>
          <Row href="/purchases/new" icon="truck" end={privacy ? <Icon name="lock" size={18} /> : null}>{t("more.purchase")}</Row>
          <Row href="/suppliers" icon="box">{t("more.suppliers")}</Row>
          <Row href="/labels" icon="printer">{t("more.labels")}</Row>
        </Divided>
      </Section>
      <Section title={t("more.account")}>
        <Divided>
          <Row href="/expenses" icon="wallet">{t("more.expenses")}</Row>
          <Row href="/close-day" icon="calendar">{t("more.close")}</Row>
          <Row href="/reports" icon="chart" end={privacy ? t("more.partHidden") : null}>{t("more.reports")}</Row>
        </Divided>
      </Section>
      <Section title={t("more.data")}>
        <Divided>
          <Row href="/import-export" icon="download">{t("more.import")}</Row>
          <Row href="/settings" icon="archive" end={overdue ? <><Icon name="alert" size={18} className="text-warn" />{t("more.daysAgo", { n: fmt.id(days) })}</> : null}>{t("more.backup")}</Row>
        </Divided>
      </Section>
      <Section>
        <Divided>
          <Row href="/settings" icon="sliders">{t("more.settings")}</Row>
        </Divided>
      </Section>
      <Section className="space-y-1 text-center">
        <Link href="/setup" className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{t("more.firstRun")}</Link>
        <p className="text-sm text-muted">{t("more.version")}</p>
        <button type="button" onClick={() => setDemoOpen(true)} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-blue-text underline">{t("demo.title")}</button>
      </Section>
    </Screen>
  );
}
