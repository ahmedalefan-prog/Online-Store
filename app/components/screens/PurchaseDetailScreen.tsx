"use client";
// S24 Purchase detail: lines and totals of a saved purchase. Opens with the privacy PIN.
import Link from "next/link";
import { PrivacyGate } from "@/components/PrivacyGate";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { BigFigure, BigMoney, Button, Empty, KV, Money, Panel, Section, Sep, StripCard, Thumb } from "@/components/ui";
import { useQuery } from "@/lib/data/provider";
import { useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";

export function PurchaseDetailScreen({ id }: { id: string }) {
  const { tr } = useSession();
  return (
    <PrivacyGate title={tr("جزئیات خرید")} closeHref="/suppliers" reason={tr("برای دیدن بهای خرید، رمز حریم خصوصی لازم است")} action={tr("باز کردن خرید")}>
      <Detail id={id} />
    </PrivacyGate>
  );
}

function Detail({ id }: { id: string }) {
  const { tr, t, fmt } = useSession();
  const res = useQuery((r) => r.purchases.getPurchase(id), [id]);
  if (res.error || res.data === undefined) return <Screen header={<DetailHeader title={tr("جزئیات خرید")} backHref="/suppliers" />}><QueryView q={res}>{() => null}</QueryView></Screen>;
  const p = res.data;
  if (!p) return <Screen header={<DetailHeader title={tr("جزئیات خرید")} backHref="/suppliers" />}><Empty icon="truck" text={tr("این خرید پیدا نشد")} action={<Button href="/suppliers">{tr("بازگشت به تأمین‌کنندگان")}</Button>} /></Screen>;
  const base = p.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const supHref = p.supplierId ? `/suppliers/view/?id=${p.supplierId}` : "/suppliers";
  return (
    <Screen header={<DetailHeader title={tr("خرید {date}", { date: fmt.dateI(p.date) })} sub={p.supplierName ?? undefined} backHref={supHref} />}
      bar={<Button full size="lg" variant="secondary" icon="printer" href="/labels?from=purchase">{tr("چاپ برچسب این خرید")}</Button>} barHeight="6.5rem">
      <Section>
        <StripCard pad="px-4 py-4">
          <BigFigure caption={tr("جمع کل خرید")}><BigMoney v={p.total} /></BigFigure>
          <p className="mt-1 text-center text-sm text-muted">{tr("{pieces} عدد در {n} ردیف", { pieces: fmt.id(p.qty), n: fmt.id(p.lines.length) })}</p>
        </StripCard>
      </Section>
      <Section>
        <Panel className="p-4">
          <KV k={tr("تأمین‌کننده")} v={p.supplierId && p.supplierName ? <Link href={supHref} className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{p.supplierName}</Link> : "—"} />
          <KV k={tr("تاریخ")} v={<span>{fmt.dateI(p.date)}<Sep />{fmt.weekdayI(p.date)}</span>} />
          <KV k={tr("روش پرداخت")} v={t(`m.${p.method}` as Key)} />
        </Panel>
      </Section>
      <Section title={tr("اقلام")}>
        <ul className="divide-y divide-line overflow-hidden card">
          {p.lines.map((l) => (
            <li key={l.variantId} className="flex items-center gap-3 px-3 py-2">
              <Thumb name={l.productName} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{l.productName}</span>
                <span className="block text-sm text-muted"><bdi>{fmt.id(l.size)}</bdi><Sep />{l.color}</span>
                <span className="block text-sm text-muted">{tr("{qty} عدد در", { qty: fmt.id(l.qty) })} <Money v={l.unitCost} /></span>
              </span>
              <span className="font-semibold"><Money v={l.qty * l.unitCost} /></span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={tr("جمع‌بندی")}>
        <Panel className="p-4">
          <KV k={tr("جمع ردیف‌ها")} v={<Money v={base} />} />
          <KV k={p.extraNote ? tr("هزینهٔ جانبی ({note})", { note: p.extraNote }) : tr("هزینهٔ جانبی")} v={<Money v={p.extra} />} />
          <div className="border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={p.total} />} /></div>
        </Panel>
      </Section>
    </Screen>
  );
}
