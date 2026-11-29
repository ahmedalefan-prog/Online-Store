"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { ErrorBox, QueryView, Skeleton } from "@/components/States";
import { Button, Empty, Money, Tag, Thumb, Sep } from "@/components/ui";
import { usePaged, useQuery } from "@/lib/data/provider";
import type { ProductListItem } from "@/lib/db/repositories/catalog";
import { toLatinDigits } from "@/lib/format";
import { useQ, useSession } from "@/lib/session";

export default function ProductsPage() {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const [filter, setFilter] = useState<"all" | "low" | "archived">(q.get("filter") === "low" ? "low" : q.get("state") === "archived" ? "archived" : "all");
  const [cat, setCat] = useState<string | null>(q.get("cat"));
  const [text, setText] = useState(q.get("find") ?? "");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");
  const needle = toLatinDigits(text).trim();

  const meta = useQuery(async (r) => ({ cats: await r.catalog.listCategories(), lowCount: await r.stock.lowStockCount() }));
  const cats = meta.data?.cats ?? [];
  const lowCount = meta.data?.lowCount ?? 0;
  const low = useQuery((r) => (filter === "low" ? r.stock.lowStock(200) : Promise.resolve([])), [filter]);
  const paged = usePaged<ProductListItem>((r, after, limit) => r.catalog.listProducts({ q: needle, categoryId: cat ?? undefined, archived: filter === "archived", after: after ? { name: after.name, id: after.id } : undefined, limit }), 40, [filter === "archived", cat, needle]);
  const list = paged.items;

  const filterGroups: FilterGroup[] = [
    { id: "status", label: tr("وضعیت موجودی"), value: filter === "all" ? null : filter, onChange: (v) => { setFilter((v as "low" | "archived" | null) ?? "all"); if (v === "low") setCat(null); },
      options: [{ value: "low", label: tr("کمبود موجودی ({lowCount})", { lowCount: fmt.id(lowCount) }) }, { value: "archived", label: tr("بایگانی‌شده") }] },
    { id: "cat", label: tr("دسته"), value: cat, onChange: (v) => { setCat(v); if (v && filter === "low") setFilter("all"); }, options: cats.map((c) => ({ value: c.id, label: c.name })) },
  ];
  const active = [filter === "low" && tr("کمبود موجودی"), filter === "archived" && tr("بایگانی‌شده"), cat && cats.find((c) => c.id === cat)?.name].filter(Boolean) as string[];
  const clearFilters = () => { setFilter("all"); setCat(null); };
  const resultCount = filter === "low" ? low.data?.length ?? 0 : list.length;

  return (
    <Screen
      header={<ListHeader title={t("nav.products")} add={{ label: tr("جدید"), name: tr("افزودن محصول"), href: "/products/new" }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام محصول یا بارکد") }} filter={{ count: active.length, onOpen: () => setSheet(true) }} />}
      tab="products" fab>
      <ActiveFilters labels={active} onClear={clearFilters} />
      <div className="h-3" />

      {filter === "low" ? (
        <QueryView q={low} rows={4}>
          {(rows) => rows.length === 0 ? (
            <Empty icon="check" text={tr("همه کالاها موجودی کافی دارند")} />
          ) : (
            <div className="space-y-3 px-4">
              <Button full variant="secondary" icon="truck" href="/purchases/new?from=low">{tr("افزودن همه به خرید")}</Button>
              <ul className="divide-y divide-line overflow-hidden card">
                {rows.map((v) => (
                  <li key={v.variantId} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{v.productName}</p>
                      <p className="text-sm text-muted"><bdi>{fmt.id(v.size)}</bdi><Sep />{v.color}</p>
                      <p className="text-sm font-semibold text-warn"><Icon name="alert" size={14} className="me-1 inline" />{tr("موجود")} <bdi>{fmt.id(v.available)}</bdi>  {tr("از حداقل")} <bdi>{fmt.id(v.threshold)}</bdi></p>
                    </div>
                    <Button size="sm" variant="secondary" href={`/purchases/new?from=low&only=${encodeURIComponent(v.variantId)}`}>{tr("افزودن {split} {size} به خرید", { split: v.productName.split(" ")[0], size: fmt.id(v.size) })}</Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </QueryView>
      ) : paged.error ? <ErrorBox error={paged.error} onRetry={paged.reload} /> : paged.loading ? (
        <div className="px-4"><Skeleton rows={5} /></div>
      ) : list.length === 0 ? (
        !needle && !cat && filter === "all" ? (
          <Empty text={tr("هنوز محصولی ندارید")} action={<><Button href="/products/new">{tr("افزودن محصول")}</Button><Button variant="secondary" href="/import-export">{tr("وارد کردن از اکسل")}</Button></>} />
        ) : filter === "archived" && !needle && !cat ? (
          <Empty icon="archive" text={tr("محصول بایگانی‌شده‌ای ندارید")} />
        ) : (
          <Empty icon="search" text={tr("محصولی پیدا نشد")} action={<Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); clearFilters(); }}>{t("c.clearFilters")}</Button>} />
        )
      ) : (
        <>
          <ul className="mx-4 divide-y divide-line overflow-hidden card">
            {list.map((p) => {
              const cname = cats.find((c) => c.id === p.categoryId)?.name;
              return (
                <li key={p.id}>
                  <Link href={`/products/view/?id=${p.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                    <Thumb name={p.name} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="block text-sm text-muted">{cname}<Sep /><Money v={p.price} /></span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="font-semibold">{t("c.piece", { n: fmt.id(p.totalStock) })}</span>
                      {p.lowCount > 0 ? <Tag tone="warn" icon="alert">{tr("کم")}</Tag> : null}
                      {filter === "archived" ? <Tag icon="archive">{tr("بایگانی‌شده")}</Tag> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {paged.hasMore ? <div className="px-4 pt-3"><Button full variant="secondary" loading={paged.loadingMore} onClick={paged.loadMore}>{tr("نمایش بیشتر")}</Button></div> : null}
        </>
      )}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} groups={filterGroups} resultCount={resultCount} activeCount={active.length} onClear={clearFilters} />
    </Screen>
  );
}
