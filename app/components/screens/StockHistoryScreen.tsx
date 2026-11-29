"use client";
// S14 Stock history: every movement of a product's variants (sale, reservation, purchase, return, adjustment).
import Link from "next/link";
import { useMemo, useState } from "react";
import { AdjustSheet, useReasonLabel } from "@/components/AdjustSheet";
import { Icon } from "@/components/Icon";
import { DetailHeader, Screen } from "@/components/Shell";
import { ErrorBox, QueryView, Skeleton } from "@/components/States";
import { Badge, Button, Chip, Empty, Field, KV, Money, Panel, Section, Sep } from "@/components/ui";
import { usePaged, useQuery } from "@/lib/data/provider";
import type { MovementRow } from "@/lib/db/repositories/stock";
import { useQ, useSession } from "@/lib/session";

const META: Record<string, { icon: string; tone: "orange" | "green" | "blue" | "neutral" }> = {
  sale: { icon: "orders", tone: "blue" },
  reserve: { icon: "lock", tone: "neutral" },
  release: { icon: "undo", tone: "neutral" },
  purchase: { icon: "truck", tone: "green" },
  purchase_return: { icon: "truck", tone: "orange" },
  return_in: { icon: "undo", tone: "green" },
  damaged: { icon: "alert", tone: "orange" },
  adjust: { icon: "edit", tone: "orange" },
};
type TypeFilter = "all" | "sale" | "purchase" | "adjust" | "other";

export function StockHistoryScreen({ id }: { id: string }) {
  const { tr } = useSession();
  const pq = useQuery((r) => r.catalog.getProduct(id), [id]);
  return (
    <QueryView q={pq} rows={3}>
      {(product) => product ? <History product={product} /> : (
        <Screen header={<DetailHeader title={tr("تاریخچهٔ موجودی")} backHref="/products" />}><Empty text={tr("این محصول پیدا نشد")} action={<Button href="/products">{tr("بازگشت به محصولات")}</Button>} /></Screen>
      )}
    </QueryView>
  );
}

function History({ product }: { product: NonNullable<Awaited<ReturnType<import("@/lib/data/provider").Repo["catalog"]["getProduct"]>>> }) {
  const { tr, fmt } = useSession();
  const q = useQ();
  const [variantId, setVariantId] = useState<string>(q.get("variant") ?? "all");
  const [type, setType] = useState<TypeFilter>("all");
  const [adjust, setAdjust] = useState(q.get("sheet") === "adjust");
  const reasonLabel = useReasonLabel();
  const paged = usePaged<MovementRow>((r, after, limit) => r.stock.listMovements({ productId: product.id, variantId: variantId === "all" ? undefined : variantId, before: after ? { at: after.at, id: after.id } : undefined, limit }), 40, [product.id, variantId]);

  const all = paged.items;
  const qty = (m: MovementRow) => (m.type === "reserve" || m.type === "release" ? m.reservedDelta : m.onHandDelta);
  const shown = useMemo(() => all.filter((m) => type === "all" || (type === "other" ? m.type === "reserve" || m.type === "release" || m.type === "return_in" : type === "adjust" ? m.type === "adjust" || m.type === "damaged" : type === "purchase" ? m.type === "purchase" || m.type === "purchase_return" : m.type === type)), [all, type]);
  const dates = [...new Set(shown.map((m) => m.businessDate))];
  const vs = variantId === "all" ? product.variants : product.variants.filter((v) => v.id === variantId);
  const onHand = vs.reduce((s, v) => s + v.onHand, 0);
  const reserved = vs.reduce((s, v) => s + v.reserved, 0);
  const avail = vs.reduce((s, v) => s + v.available, 0);
  const label = (m: MovementRow) => `${fmt.id(m.size)} ${m.color}`;
  const typeName = (m: MovementRow) => ({ sale: tr("فروش"), reserve: tr("رزرو برای سفارش"), release: tr("آزاد شدن رزرو"), purchase: tr("خرید"), purchase_return: tr("برگشت به تأمین‌کننده"), return_in: tr("مرجوعی به قفسه"), damaged: tr("خرابی"), adjust: tr("تنظیم موجودی") } as Record<string, string>)[m.type] ?? m.type;
  const qtyText = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt.id(Math.abs(n))}`;

  return (
    <Screen header={<DetailHeader title={tr("تاریخچهٔ موجودی")} sub={product.name} backHref={`/products/view/?id=${product.id}`} />}
      bar={<Button full size="lg" icon="edit" onClick={() => setAdjust(true)}>{tr("ثبت شمارش موجودی")}</Button>} barHeight="6.5rem">
      <Section>
        <Field label={tr("تنوع")}>
          {(p) => <select {...p} value={variantId} onChange={(e) => setVariantId(e.target.value)}><option value="all">{tr("همهٔ تنوع‌ها")}</option>{product.variants.filter((v) => !v.archived).map((v) => <option key={v.id} value={v.id}>{`${fmt.id(v.size)} ${v.color}`}</option>)}</select>}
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
      {paged.error ? <ErrorBox error={paged.error} onRetry={paged.reload} /> : paged.loading ? <div className="px-4"><Skeleton rows={4} /></div> : shown.length === 0 ? (
        <Empty icon="file" text={tr("هنوز حرکتی ثبت نشده")} action={<Button variant="secondary" onClick={() => { setType("all"); setVariantId("all"); }}>{tr("پاک کردن فیلترها")}</Button>} />
      ) : (
        <>
        {dates.map((d) => (
          <Section key={d} title={tr("{d}، {d2}", { d: fmt.dateI(d), d2: fmt.weekdayI(d) })}>
            <ul className="divide-y divide-line overflow-hidden card">
              {shown.filter((m) => m.businessDate === d).map((m) => {
                const n = qty(m);
                const soft = m.type === "reserve" || m.type === "release";
                const inner = (
                  <>
                    <Badge icon={(META[m.type] ?? META.adjust).icon} tone={(META[m.type] ?? META.adjust).tone} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{typeName(m)}</span>
                      <span className="block truncate text-sm text-muted">
                        {variantId === "all" ? <>{label(m)}<Sep /></> : null}
                        {m.refType === "order" ? <>{tr("سفارش")} <bdi>{fmt.id(m.refNumber ?? 0)}</bdi></> : m.refType === "purchase" ? <>{tr("خرید")}</> : <>{reasonLabel(m.reason ?? "")}{m.note ? <>{tr("، ")}{m.note}</> : null}</>}
                      </span>
                      {m.unitCost !== null && (m.type === "purchase" || m.type === "sale") ? <span className="block text-xs text-muted">{tr("بهای واحد")} <Money v={m.unitCost} sensitive /></span> : null}
                    </span>
                    <span className={`text-base font-semibold ${soft ? "text-muted" : ""}`}>
                      <bdi dir="ltr">{qtyText(n)}</bdi>
                      {soft ? <span className="block text-xs font-normal">{tr("رزرو")}</span> : null}
                    </span>
                    {m.refType === "order" || m.refType === "purchase" ? <Icon name="chevron" size={18} className="text-muted" /> : null}
                  </>
                );
                const cls = "flex min-h-16 items-center gap-3 px-3 py-2";
                if (m.refType === "order" && m.refNumber) return <li key={m.id}><Link href={`/orders/view/?n=${m.refNumber}`} className={`${cls} hover:bg-soft active:bg-line`}>{inner}</Link></li>;
                if (m.refType === "purchase" && m.refId) return <li key={m.id}><Link href={`/purchases/view/?id=${m.refId}`} className={`${cls} hover:bg-soft active:bg-line`}>{inner}</Link></li>;
                return <li key={m.id} className={cls}>{inner}</li>;
              })}
            </ul>
          </Section>
        ))}
        {paged.hasMore ? <div className="px-4 pt-1"><Button full variant="secondary" loading={paged.loadingMore} onClick={paged.loadMore}>{tr("نمایش بیشتر")}</Button></div> : null}
        </>
      )}
      <AdjustSheet open={adjust} onClose={() => setAdjust(false)} product={product} variantId={variantId === "all" ? null : variantId} />
    </Screen>
  );
}
