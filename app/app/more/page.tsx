"use client";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Screen, TabHeader } from "@/components/Shell";
import { Divided, Row, Section } from "@/components/ui";
import { useQuery } from "@/lib/data/provider";
import { diffDaysIso, tehranDate } from "@/lib/domain/dates";
import { useSession } from "@/lib/session";

export default function MorePage() {
  const { tr, t, fmt, privacy, setDemoOpen } = useSession();
  const info = useQuery(async (r) => {
    const [customers, due, low, s, overdue] = await Promise.all([r.parties.customerCount(), r.orders.dueInstallments({ until: tehranDate(new Date()) }), r.stock.lowStockCount(), r.settings.getSettings(), r.settings.backupOverdue()]);
    return { customers, due: due.length, low, last: s.lastBackupAt, overdue };
  });
  const d = info.data;
  const overdue = !!d?.overdue;
  const days = d?.last ? diffDaysIso(tehranDate(new Date()), tehranDate(d.last)) : null;
  return (
    <Screen header={<TabHeader title={t("more.title")} />} tab="more">
      <Section title={t("more.sales")}>
        <Divided>
          <Row href="/customers" icon="user" end={d ? <bdi>{fmt.id(d.customers)}</bdi> : null}>{t("more.customers")}</Row>
          <Row href="/debts" icon="coins" end={d ? tr("{due} قسط", { due: fmt.id(d.due) }) : null}>{t("more.debts")}</Row>
        </Divided>
      </Section>
      <Section title={t("more.stock")}>
        <Divided>
          <Row href="/categories" icon="tag">{t("more.categories")}</Row>
          <Row href="/products?filter=low" icon="alert" end={d ? <bdi>{fmt.id(d.low)}</bdi> : null}>{t("more.low")}</Row>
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
          <Row href="/settings" icon="archive" end={overdue ? <><Icon name="alert" size={18} className="text-warn" />{days === null ? tr("هنوز نشده") : t("more.daysAgo", { n: fmt.id(days) })}</> : null}>{t("more.backup")}</Row>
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
