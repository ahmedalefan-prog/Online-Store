"use client";
// S03 Search: one field, results grouped into products, customers and orders.
// `?q=` pre-fills the field (the barcode scanner can send a scanned code here).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { StatusTag } from "@/components/OrderBits";
import { Screen } from "@/components/Shell";
import { ErrorBox, Skeleton } from "@/components/States";
import { Chip, Digits, IconButton, Section, Thumb } from "@/components/ui";
import { normText } from "@/lib/data/search";
import { useQuery } from "@/lib/data/provider";
import type { SearchResults } from "@/lib/db/repositories/search";
import { useQ, useSession } from "@/lib/session";

const LIMIT = 4;

export function SearchScreen() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const router = useRouter();
  const [text, setText] = useState(q.get("q") ?? "");
  const [all, setAll] = useState<Record<string, boolean>>({});
  // The query runs 200 ms after the last key; the data layer searches with indexes and returns at most 40 rows per group.
  const [term, setTerm] = useState(text);
  useEffect(() => { const id = setTimeout(() => setTerm(text), 200); return () => clearTimeout(id); }, [text]);
  const n = normText(term);
  const found = useQuery<SearchResults | null>((r) => (n.length === 0 ? Promise.resolve(null) : r.search.searchAll(term, 40)), [term]);
  const res = found.data ?? null;
  const waiting = n.length > 0 && found.data === undefined && !found.error;

  const total = res ? res.products.length + res.customers.length + res.orders.length : 0;
  const group = (key: string, title: string, items: ReactNode[]) => {
    if (items.length === 0) return null;
    const open = all[key];
    return (
      <Section title={`${title} (${fmt.id(items.length)})`}>
        <ul className="divide-y divide-line overflow-hidden card">{(open ? items : items.slice(0, LIMIT)).map((it, i) => <li key={i}>{it}</li>)}</ul>
        {items.length > LIMIT ? (
          <button type="button" onClick={() => setAll({ ...all, [key]: !open })} className="mt-1 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-blue-text underline">
            {open ? tr("نمایش کمتر") : tr("نمایش همهٔ {n} نتیجه", { n: fmt.id(items.length) })}
          </button>
        ) : null}
      </Section>
    );
  };

  const header = (
    <header className="glass sticky top-banner z-30">
      <div className="mx-auto flex h-14 max-w-lg items-center gap-1 ps-1 pe-3">
        <IconButton icon="back" label={t("c.back")} onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} />
        <label htmlFor="global-search" className="sr-only">{t("c.search")}</label>
        <div className="relative min-w-0 flex-1">
          <Icon name="search" size={20} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" />
          <input id="global-search" type="search" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("محصول، بارکد، مشتری، تلفن یا شمارهٔ سفارش")}
            className="block min-h-11 w-full rounded-full border border-line bg-panel ps-10 pe-3 text-base" />
        </div>
      </div>
    </header>
  );

  return (
    <Screen header={header}>
      {found.error ? <ErrorBox error={found.error} onRetry={found.reload} /> : waiting ? <div className="px-4 pt-3"><Skeleton rows={3} /></div> : !res ? (
        <>
          <Section title={tr("نمونه‌های جستجو")}>
            <div className="flex flex-wrap gap-2">
              {[tr("مانتو"), tr("مریم")].map((s) => <Chip key={s} icon="search" onClick={() => setText(s)}>{/^\d+$/.test(s) ? <Digits v={s} /> : s}</Chip>)}
            </div>
          </Section>
          <Section>
            <p className="rounded-lg bg-soft p-3 text-sm text-muted"><Icon name="info" size={16} className="me-1 inline" />{tr("یک کادر برای همه چیز: نام یا بخشی از نام، بارکد کامل، شمارهٔ تلفن (با یا بدون صفر) و شمارهٔ سفارش.")}</p>
          </Section>
        </>
      ) : total === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center" role="status">
          <span className="flex size-14 items-center justify-center rounded-full bg-soft text-muted"><Icon name="search" size={28} /></span>
          <p className="text-base font-semibold">{tr("چیزی پیدا نشد")}</p>
          <p className="text-sm text-muted">{tr("برای «{text}» محصول، مشتری یا سفارشی نیست.", { text: text.trim() })}</p>
          {/^\d{8,}$/.test(n) ? <Link href={`/products/new?barcode=${n}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-5 font-semibold text-accent-ink"><Icon name="plus" size={20} />{tr("افزودن محصول با این بارکد")}</Link> : null}
        </div>
      ) : (
        <>
          <p className="px-4 pt-3 text-sm text-muted" role="status">{tr("{n} نتیجه", { n: fmt.id(total) })}</p>
          {group("p", tr("محصولات"), (res?.products ?? []).map((p) => (
            <Link key={p.id + (p.variantId ?? "")} href={`/products/view/?id=${p.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
              <Thumb name={p.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                {p.matchedBarcode ? <span className="block text-sm text-muted"><Digits v={p.matchedBarcode} /></span> : null}
              </span>
              <Icon name="chevron" size={18} className="text-muted" />
            </Link>
          )))}
          {group("c", tr("مشتریان"), (res?.customers ?? []).map((c) => (
            <Link key={c.id} href={`/customers/view/?id=${c.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
              <Thumb name={c.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block text-sm text-muted">{c.phone ? <Digits v={c.phone} /> : tr("بدون تلفن")}</span>
              </span>
              <Icon name="chevron" size={18} className="text-muted" />
            </Link>
          )))}
          {group("o", tr("سفارش‌ها"), (res?.orders ?? []).map((o) => (
            <Link key={o.number} href={`/orders/view/?n=${o.number}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{tr("سفارش")} <bdi>{fmt.id(o.number)}</bdi></span>
                <span className="block truncate text-sm text-muted">{o.customerName ?? tr("بدون مشتری")}</span>
              </span>
              <StatusTag status={o.status as "new" | "delivered" | "cancelled"} />
            </Link>
          )))}
        </>
      )}
    </Screen>
  );
}
