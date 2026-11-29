"use client";
// S14 Stock history: every movement of a product's variants (sale, reservation, purchase, return, adjustment).
import Link from "next/link";
import { useMemo, useState } from "react";
import { AdjustSheet, useReasonLabel } from "@/components/AdjustSheet";
import { Icon } from "@/components/Icon";
import { DetailHeader, Screen } from "@/components/Shell";
import { Badge, Button, Chip, Empty, Field, KV, Money, Panel, Section, Sep } from "@/components/ui";
import { movementsFor } from "@/lib/data/movements";
import { available } from "@/lib/data/products";
import { useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";
import type { Movement, MovementType } from "@/lib/types";

const META: Record<MovementType, { icon: string; tone: "orange" | "green" | "blue" | "neutral" }> = {
  sale: { icon: "orders", tone: "blue" },
  reserve: { icon: "lock", tone: "neutral" },
  release: { icon: "undo", tone: "neutral" },
  purchase: { icon: "truck", tone: "green" },
  return_in: { icon: "undo", tone: "green" },
  adjust: { icon: "edit", tone: "orange" },
};
type TypeFilter = "all" | "sale" | "purchase" | "adjust" | "other";

export function StockHistoryScreen({ id }: { id: string }) {
  const { tr, fmt } = useSession();
  const q = useQ();
  const data = useData();
  const product = data.products.find((p) => p.id === id);
  const [variantId, setVariantId] = useState<string>(q.get("variant") ?? "all");
  const [type, setType] = useState<TypeFilter>("all");
  const [adjust, setAdjust] = useState(q.get("sheet") === "adjust");
  const reasonLabel = useReasonLabel();

  const all = useMemo(() => (product ? movementsFor({ orders: data.orders, purchases: data.purchases, adjustments: data.adjustments, products: data.products, productId: id }) : []), [data, id, product]);
  if (!product) return <Screen header={<DetailHeader title={tr("تاریخچهٔ موجودی")} backHref="/products" />}><Empty text={tr("این محصول پیدا نشد")} action={<Button href="/products">{tr("بازگشت به محصولات")}</Button>} /></Screen>;

  const shown = (q.get("state") === "empty" ? [] : all).filter((m) => (variantId === "all" || m.variantId === variantId) && (type === "all" || (type === "other" ? m.type === "reserve" || m.type === "release" || m.type === "return_in" : m.type === type)));
  const dates = [...new Set(shown.map((m) => m.date))];
  const vs = variantId === "all" ? product.variants : product.variants.filter((v) => v.id === variantId);
  const onHand = vs.reduce((s, v) => s + v.onHand, 0);
  const reserved = vs.reduce((s, v) => s + v.reserved, 0);
  const avail = vs.reduce((s, v) => s + available(v), 0);
  const label = (m: Movement) => {
    const v = product.variants.find((x) => x.id === m.variantId);
    return v ? `${fmt.id(v.size)} ${v.color}` : "";
  };
  const typeName = (m: Movement) => ({ sale: tr("فروش"), reserve: tr("رزرو برای سفارش"), release: tr("آزاد شدن رزرو"), purchase: tr("خرید"), return_in: tr("مرجوعی به قفسه"), adjust: tr("تنظیم موجودی") })[m.type];
  const qtyText = (m: Movement) => `${m.qty > 0 ? "+" : "−"}${fmt.id(Math.abs(m.qty))}`;

  return (
    <Screen header={<DetailHeader title={tr("تاریخچهٔ موجودی")} sub={product.name} backHref={`/products/${product.id}`} />}
      bar={<Button full size="lg" icon="edit" onClick={() => setAdjust(true)}>{tr("ثبت شمارش موجودی")}</Button>} barHeight="6.5rem">
      <Section>
        <Field label={tr("تنوع")}>
          {(p) => <select {...p} value={variantId} onChange={(e) => setVariantId(e.target.value)}><option value="all">{tr("همهٔ تنوع‌ها")}</option>{product.variants.map((v) => <option key={v.id} value={v.id}>{`${fmt.id(v.size)} ${v.color}`}</option>)}</select>}
        </Field>
      </Section>
      <Section>
        <Panel className="p-4">
          <KV k={tr("موجودی در قفسه")} v={<bdi>{fmt.id(onHand)}</bdi>} />
          <KV k={tr("رزرو")} v={<bdi>{fmt.id(reserved)}</bdi>} />
          <div className="border-t border-line pt-2"><KV strong k={tr("قابل فروش")} v={<bdi>{fmt.id(avail)}</bdi>} /></div>
        </Panel>
      </Section>
      <div role="group" aria-label={tr("نوع حرکت")} className="flex items-center gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {([["all", tr("همه")], ["sale", tr("فروش")], ["purchase", tr("خرید")], ["adjust", tr("شمارش و تنظیم")], ["other", tr("رزرو و مرجوعی")]] as [TypeFilter, string][]).map(([k, l]) => <Chip key={k} selected={type === k} onClick={() => setType(k)}>{l}</Chip>)}
      </div>
      {shown.length === 0 ? (
        <Empty icon="file" text={tr("هنوز حرکتی ثبت نشده")} action={<Button variant="secondary" onClick={() => { setType("all"); setVariantId("all"); }}>{tr("پاک کردن فیلترها")}</Button>} />
      ) : (
        dates.map((d) => (
          <Section key={d} title={tr("{d}، {d2}", { d: fmt.date(d), d2: fmt.weekday(d) })}>
            <ul className="divide-y divide-line overflow-hidden card">
              {shown.filter((m) => m.date === d).map((m) => {
                const inner = (
                  <>
                    <Badge icon={META[m.type].icon} tone={META[m.type].tone} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{typeName(m)}</span>
                      <span className="block truncate text-sm text-muted">
                        {variantId === "all" ? <>{label(m)}<Sep /></> : null}
                        {m.refType === "order" ? <>{tr("سفارش")} <bdi>{fmt.id(m.refId)}</bdi></> : m.refType === "purchase" ? <>{tr("خرید")} <bdi>{fmt.id(Number(String(m.refId).replace("pu-", "")))}</bdi></> : <>{reasonLabel(String(m.reason ?? "").split("|")[0])}{String(m.reason).includes("|") ? <>{tr("، ")}{String(m.reason).split("|")[1]}</> : null}</>}
                      </span>
                      {m.unitCost !== undefined && (m.type === "purchase" || m.type === "sale") ? <span className="block text-xs text-muted">{tr("بهای واحد")} <Money v={m.unitCost} sensitive /></span> : null}
                    </span>
                    <span className={`text-base font-semibold ${m.type === "reserve" || m.type === "release" ? "text-muted" : ""}`}>
                      <bdi dir="ltr">{qtyText(m)}</bdi>
                      {m.type === "reserve" || m.type === "release" ? <span className="block text-xs font-normal">{tr("رزرو")}</span> : null}
                    </span>
                    {m.refType !== "adjustment" ? <Icon name="chevron" size={18} className="text-muted" /> : null}
                  </>
                );
                const cls = "flex min-h-16 items-center gap-3 px-3 py-2";
                if (m.refType === "order") return <li key={m.id}><Link href={`/orders/${m.refId}`} className={`${cls} hover:bg-soft active:bg-line`}>{inner}</Link></li>;
                if (m.refType === "purchase") return <li key={m.id}><Link href={`/purchases/${m.refId}`} className={`${cls} hover:bg-soft active:bg-line`}>{inner}</Link></li>;
                return <li key={m.id} className={cls}>{inner}</li>;
              })}
            </ul>
          </Section>
        ))
      )}
      <AdjustSheet open={adjust} onClose={() => setAdjust(false)} product={product} variantId={variantId === "all" ? null : variantId} />
    </Screen>
  );
}
