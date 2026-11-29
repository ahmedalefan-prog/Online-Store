"use client";
// S03 Search: one field, results grouped into products, customers and orders.
// `?q=` pre-fills the field (the barcode scanner can send a scanned code here).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { StatusTag } from "@/components/OrderBits";
import { Screen } from "@/components/Shell";
import { Chip, Digits, IconButton, Money, Section, Sep, Tag, Thumb } from "@/components/ui";
import { orderTotals } from "@/lib/data/orders";
import { totalStock } from "@/lib/data/products";
import { normText, phoneKey } from "@/lib/data/search";
import { useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";

const LIMIT = 4;

export function SearchScreen() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const router = useRouter();
  const data = useData();
  const [text, setText] = useState(q.get("q") ?? "");
  const [all, setAll] = useState<Record<string, boolean>>({});

  const n = normText(text);
  const pk = phoneKey(text);
  const res = useMemo(() => {
    if (n.length === 0) return null;
    const products = data.products.filter((p) => normText(p.name).includes(n) || p.variants.some((v) => v.barcode.includes(n)));
    const customers = data.customers.filter((c) => normText(c.name).includes(n) || (pk.length >= 3 && phoneKey(c.phone ?? "").includes(pk)));
    const orders = data.orders.filter((o) => String(o.number).includes(n) || (n.length >= 2 && customers.some((c) => c.id === o.customerId)));
    return { products, customers, orders };
  }, [n, pk, data.products, data.customers, data.orders]);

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
      {!res ? (
        <>
          <Section title={tr("نمونه‌های جستجو")}>
            <div className="flex flex-wrap gap-2">
              {[tr("مانتو"), "2000000010017", "09121234567", "1042", tr("مریم")].map((s) => <Chip key={s} icon="search" onClick={() => setText(s)}>{/^\d+$/.test(s) ? <Digits v={s} /> : s}</Chip>)}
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
          {group("p", tr("محصولات"), (res?.products ?? []).map((p) => {
            const hit = p.variants.find((v) => v.barcode.includes(n));
            const stock = totalStock(p);
            return (
              <Link key={p.id} href={`/products/${p.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                <Thumb name={p.name} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block text-sm text-muted">{hit ? <><Digits v={hit.barcode} /><Sep />{fmt.id(hit.size)} {hit.color}</> : <Money v={p.price} />}</span>
                </span>
                <span className="flex flex-col items-end gap-1 text-sm">
                  <span className="font-semibold">{t("c.piece", { n: fmt.id(stock) })}</span>
                  {p.archived ? <Tag icon="archive">{tr("بایگانی‌شده")}</Tag> : null}
                </span>
              </Link>
            );
          }))}
          {group("c", tr("مشتریان"), (res?.customers ?? []).map((c) => (
            <Link key={c.id} href={`/customers/${c.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
              <Thumb name={c.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block text-sm text-muted">{c.phone ? <Digits v={c.phone} /> : tr("بدون تلفن")}{c.city ? <><Sep />{c.city}</> : null}</span>
              </span>
              <Icon name="chevron" size={18} className="text-muted" />
            </Link>
          )))}
          {group("o", tr("سفارش‌ها"), (res?.orders ?? []).map((o) => {
            const c = data.customers.find((x) => x.id === o.customerId);
            return (
              <Link key={o.number} href={`/orders/${o.number}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{tr("سفارش")} <bdi>{fmt.id(o.number)}</bdi></span>
                  <span className="block truncate text-sm text-muted">{c?.name ?? tr("بدون مشتری")}<Sep />{fmt.date(o.date)}</span>
                </span>
                <span className="flex flex-col items-end gap-1"><span className="font-semibold"><Money v={orderTotals(o).total} /></span><StatusTag status={o.status} /></span>
              </Link>
            );
          }))}
        </>
      )}
    </Screen>
  );
}
