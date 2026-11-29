"use client";
// S24 Purchase detail: lines and totals of a saved purchase. Opens with the privacy PIN.
import Link from "next/link";
import { PrivacyGate } from "@/components/PrivacyGate";
import { DetailHeader, Screen } from "@/components/Shell";
import { BigFigure, BigMoney, Button, Empty, KV, Money, Panel, Section, Sep, StripCard, Thumb } from "@/components/ui";
import { findVariant } from "@/lib/data/products";
import { useData } from "@/lib/data/store";
import { purchaseTotal } from "@/components/screens/SupplierScreen";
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
  const data = useData();
  const p = data.purchases.find((x) => x.id === id);
  if (!p) return <Screen header={<DetailHeader title={tr("جزئیات خرید")} backHref="/suppliers" />}><Empty icon="truck" text={tr("این خرید پیدا نشد")} action={<Button href="/suppliers">{tr("بازگشت به تأمین‌کنندگان")}</Button>} /></Screen>;
  const sup = data.suppliers.find((s) => s.id === p.supplierId);
  const base = p.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const pieces = p.lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Screen header={<DetailHeader title={tr("خرید {date}", { date: fmt.date(p.date) })} sub={sup?.name} backHref={sup ? `/suppliers/${sup.id}` : "/suppliers"} />}
      bar={<Button full size="lg" variant="secondary" icon="printer" href="/labels?from=purchase">{tr("چاپ برچسب این خرید")}</Button>} barHeight="6.5rem">
      <Section>
        <StripCard pad="px-4 py-4">
          <BigFigure caption={tr("جمع کل خرید")}><BigMoney v={purchaseTotal(p)} /></BigFigure>
          <p className="mt-1 text-center text-sm text-muted">{tr("{pieces} عدد در {n} ردیف", { pieces: fmt.id(pieces), n: fmt.id(p.lines.length) })}</p>
        </StripCard>
      </Section>
      <Section>
        <Panel className="p-4">
          <KV k={tr("تأمین‌کننده")} v={sup ? <Link href={`/suppliers/${sup.id}`} className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{sup.name}</Link> : "—"} />
          <KV k={tr("تاریخ")} v={<span>{fmt.date(p.date)}<Sep />{fmt.weekday(p.date)}</span>} />
          <KV k={tr("روش پرداخت")} v={t(`m.${p.method}` as Key)} />
        </Panel>
      </Section>
      <Section title={tr("اقلام")}>
        <ul className="divide-y divide-line overflow-hidden card">
          {p.lines.map((l) => {
            const f = findVariant(data.products, l.variantId);
            return (
              <li key={l.variantId} className="flex items-center gap-3 px-3 py-2">
                <Thumb name={f?.product.name ?? "?"} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{f?.product.name ?? tr("محصول حذف‌شده")}</span>
                  <span className="block text-sm text-muted">{f ? <>{fmt.id(f.variant.size)}<Sep />{f.variant.color}</> : null}</span>
                  <span className="block text-sm text-muted">{tr("{qty} عدد در", { qty: fmt.id(l.qty) })} <Money v={l.unitCost} /></span>
                </span>
                <span className="font-semibold"><Money v={l.qty * l.unitCost} /></span>
              </li>
            );
          })}
        </ul>
      </Section>
      <Section title={tr("جمع‌بندی")}>
        <Panel className="p-4">
          <KV k={tr("جمع ردیف‌ها")} v={<Money v={base} />} />
          <KV k={p.extraNote ? tr("هزینهٔ جانبی ({note})", { note: p.extraNote }) : tr("هزینهٔ جانبی")} v={<Money v={p.extra} />} />
          <div className="border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={purchaseTotal(p)} />} /></div>
        </Panel>
      </Section>
    </Screen>
  );
}
