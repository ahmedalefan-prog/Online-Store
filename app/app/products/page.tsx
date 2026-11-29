"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { Button, Empty, Money, Tag, Thumb, Sep } from "@/components/ui";
import { available, hasLow, lowVariants, totalStock } from "@/lib/data/products";
import { useData, useCategories } from "@/lib/data/store";
import { toLatinDigits } from "@/lib/format";
import { useQ, useSession } from "@/lib/session";

export default function ProductsPage() {
  const { tr, t, fmt, privacy } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const cats = useCategories();
  const [filter, setFilter] = useState<"all" | "low" | "archived">(q.get("filter") === "low" ? "low" : state === "archived" ? "archived" : "all");
  const [cat, setCat] = useState<string | null>(q.get("cat"));
  const [text, setText] = useState(q.get("find") ?? "");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");

  const low = useMemo(() => (state === "low-empty" ? [] : lowVariants(data.products)), [data.products, state]);
  const lowCount = lowVariants(data.products).length;
  const list = useMemo(() => {
    if (state === "empty" || state === "no-results") return [];
    const n = toLatinDigits(text).trim();
    let base = data.products.filter((p) => (filter === "archived" ? p.archived : !p.archived));
    if (filter === "archived" && base.length === 0 && state === "archived") base = data.products.filter((p) => p.id === "p-039" || p.id === "p-040");
    return base.filter((p) => (!cat || p.categoryId === cat) && (!n || p.name.includes(n) || p.variants.some((v) => v.barcode.includes(n))));
  }, [data.products, filter, cat, text, state]);

  const filterGroups: FilterGroup[] = [
    { id: "status", label: tr("وضعیت موجودی"), value: filter === "all" ? null : filter, onChange: (v) => { setFilter((v as "low" | "archived" | null) ?? "all"); if (v === "low") setCat(null); },
      options: [{ value: "low", label: tr("کمبود موجودی ({lowCount})", { lowCount: fmt.id(lowCount) }) }, { value: "archived", label: tr("بایگانی‌شده") }] },
    { id: "cat", label: tr("دسته"), value: cat, onChange: (v) => { setCat(v); if (v && filter === "low") setFilter("all"); }, options: cats.map((c) => ({ value: c.id, label: c.name })) },
  ];
  const active = [filter === "low" && tr("کمبود موجودی"), filter === "archived" && tr("بایگانی‌شده"), cat && cats.find((c) => c.id === cat)?.name].filter(Boolean) as string[];
  const clearFilters = () => { setFilter("all"); setCat(null); };
  const resultCount = filter === "low" ? low.length : list.length;

  return (
    <Screen
      header={<ListHeader title={t("nav.products")} add={{ label: tr("جدید"), name: tr("افزودن محصول"), href: "/products/new" }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام محصول یا بارکد") }} filter={{ count: active.length, onOpen: () => setSheet(true) }} />}
      tab="products" fab>
      <ActiveFilters labels={active} onClear={clearFilters} />
      <div className="h-3" />

      {filter === "low" ? (
        low.length === 0 ? (
          <Empty icon="check" text={tr("همه کالاها موجودی کافی دارند")} />
        ) : (
          <div className="space-y-3 px-4">
            <Button full variant="secondary" icon="truck" href="/purchases/new?from=low">{tr("افزودن همه به خرید")}</Button>
            <ul className="divide-y divide-line overflow-hidden card">
              {low.map((v) => {
                const p = data.products.find((x) => x.id === v.productId)!;
                return (
                  <li key={v.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="text-sm text-muted"><bdi>{fmt.id(v.size)}</bdi><Sep />{v.color}</p>
                      <p className="text-sm font-semibold text-warn"><Icon name="alert" size={14} className="me-1 inline" />{tr("موجود")} <bdi>{fmt.id(available(v))}</bdi>  {tr("از حداقل")} <bdi>{fmt.id(v.threshold)}</bdi></p>
                    </div>
                    <Button size="sm" variant="secondary" href={`/purchases/new?from=low&only=${encodeURIComponent(v.id)}`}>{tr("افزودن {split} {size} به خرید", { split: p.name.split(" ")[0], size: fmt.id(v.size) })}</Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      ) : list.length === 0 ? (
        state === "empty" ? (
          <Empty text={tr("هنوز محصولی ندارید")} action={<><Button href="/products/new">{tr("افزودن محصول")}</Button><Button variant="secondary" href="/import-export">{tr("وارد کردن از اکسل")}</Button></>} />
        ) : filter === "archived" ? (
          <Empty icon="archive" text={tr("محصول بایگانی‌شده‌ای ندارید")} />
        ) : (
          <Empty icon="search" text={tr("محصولی پیدا نشد")} action={<Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); clearFilters(); }}>{t("c.clearFilters")}</Button>} />
        )
      ) : (
        <ul className="mx-4 divide-y divide-line overflow-hidden card">
          {list.map((p) => {
            const cname = cats.find((c) => c.id === p.categoryId)?.name;
            const stock = totalStock(p);
            return (
              <li key={p.id}>
                <Link href={`/products/${p.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                  <Thumb name={p.name} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block text-sm text-muted">{cname}<Sep /><Money v={p.price} /></span>
                    {!privacy ? <span className="block text-xs text-muted">{tr("میانگین بها:")} <Money v={p.avgCost} /></span> : null}
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-semibold">{t("c.piece", { n: fmt.id(stock) })}</span>
                    {hasLow(p) ? <Tag tone="warn" icon="alert">{tr("کم")}</Tag> : null}
                    {filter === "archived" ? <Tag icon="archive">{tr("بایگانی‌شده")}</Tag> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} groups={filterGroups} resultCount={resultCount} activeCount={active.length} onClear={clearFilters} />
    </Screen>
  );
}
