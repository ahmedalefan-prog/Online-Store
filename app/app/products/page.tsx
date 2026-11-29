"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { Screen, TabHeader } from "@/components/Shell";
import { Button, Chip, Empty, Money, Tag, Thumb, Sep } from "@/components/ui";
import { available, hasLow, lowVariants, totalStock } from "@/lib/data/products";
import { useData, useCategories } from "@/lib/data/store";
import { toLatinDigits } from "@/lib/format";
import { useQ, useSession } from "@/lib/session";

export default function ProductsPage() {
  const { t, fmt, privacy } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const cats = useCategories();
  const [filter, setFilter] = useState<"all" | "low" | "archived">(q.get("filter") === "low" ? "low" : state === "archived" ? "archived" : "all");
  const [cat, setCat] = useState<string | null>(null);
  const [text, setText] = useState("");

  const low = useMemo(() => (state === "low-empty" ? [] : lowVariants(data.products)), [data.products, state]);
  const lowCount = lowVariants(data.products).length;
  const list = useMemo(() => {
    if (state === "empty" || state === "no-results") return [];
    const n = toLatinDigits(text).trim();
    let base = data.products.filter((p) => (filter === "archived" ? p.archived : !p.archived));
    if (filter === "archived" && base.length === 0 && state === "archived") base = data.products.filter((p) => p.id === "p-039" || p.id === "p-040");
    return base.filter((p) => (!cat || p.categoryId === cat) && (!n || p.name.includes(n) || p.variants.some((v) => v.barcode.includes(n))));
  }, [data.products, filter, cat, text, state]);

  return (
    <Screen header={<TabHeader title={t("nav.products")} />} tab="products" fab>
      <div className="px-4 pt-3">
        <label htmlFor="prod-search" className="sr-only">{t("c.search")}</label>
        <div className="relative">
          <Icon name="search" size={20} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" />
          <input id="prod-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="نام محصول یا بارکد"
            className="block min-h-11 w-full rounded-lg border border-line bg-panel ps-10 pe-3 text-[15px] placeholder:text-muted" />
        </div>
      </div>
      <div role="group" aria-label="فیلترها" className="flex items-center gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
        <Chip selected={filter === "all" && !cat} onClick={() => { setFilter("all"); setCat(null); }}>{t("c.all")}</Chip>
        <Chip selected={filter === "low"} icon="alert" onClick={() => setFilter(filter === "low" ? "all" : "low")}>{`کمبود موجودی (${fmt.id(lowCount)})`}</Chip>
        <Chip selected={filter === "archived"} icon="archive" onClick={() => setFilter(filter === "archived" ? "all" : "archived")}>بایگانی‌شده</Chip>
        <span className="h-6 w-px shrink-0 bg-line" aria-hidden="true" />
        {cats.map((c) => <Chip key={c.id} selected={filter !== "low" && cat === c.id} onClick={() => { if (filter === "low") setFilter("all"); setCat(cat === c.id ? null : c.id); }}>{c.name}</Chip>)}
      </div>

      {filter === "low" ? (
        low.length === 0 ? (
          <Empty icon="check" text="همه کالاها موجودی کافی دارند" />
        ) : (
          <div className="space-y-3 px-4">
            <Button full variant="secondary" icon="truck" href="/purchases/new?from=low">افزودن همه به خرید</Button>
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {low.map((v) => {
                const p = data.products.find((x) => x.id === v.productId)!;
                return (
                  <li key={v.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{p.name}</p>
                      <p className="text-sm text-muted"><bdi>{fmt.id(v.size)}</bdi><Sep />{v.color}</p>
                      <p className="text-sm font-bold text-warn"><Icon name="alert" size={14} className="me-1 inline" />موجود <bdi>{fmt.id(available(v))}</bdi> از حداقل <bdi>{fmt.id(v.threshold)}</bdi></p>
                    </div>
                    <Button size="sm" variant="secondary" href={`/purchases/new?from=low&only=${encodeURIComponent(v.id)}`}>{`افزودن ${p.name.split(" ")[0]} ${fmt.id(v.size)} به خرید`}</Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      ) : list.length === 0 ? (
        state === "empty" ? (
          <Empty text="هنوز محصولی ندارید" action={<><Button href="/products/new">افزودن محصول</Button><Button variant="secondary" href="/import-export">وارد کردن از اکسل</Button></>} />
        ) : filter === "archived" ? (
          <Empty icon="archive" text="محصول بایگانی‌شده‌ای ندارید" />
        ) : (
          <Empty icon="search" text="محصولی پیدا نشد" action={<Button variant="secondary" onClick={() => { setText(""); setCat(null); setFilter("all"); }}>{t("c.clearFilters")}</Button>} />
        )
      ) : (
        <ul className="mx-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {list.map((p) => {
            const cname = cats.find((c) => c.id === p.categoryId)?.name;
            const stock = totalStock(p);
            return (
              <li key={p.id}>
                <Link href={`/products/${p.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                  <Thumb name={p.name} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{p.name}</span>
                    <span className="block text-sm text-muted">{cname}<Sep /><Money v={p.price} /></span>
                    {!privacy ? <span className="block text-xs text-muted">میانگین بها: <Money v={p.avgCost} /></span> : null}
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-bold">{t("c.piece", { n: fmt.id(stock) })}</span>
                    {hasLow(p) ? <Tag tone="warn" icon="alert">کم</Tag> : null}
                    {filter === "archived" ? <Tag icon="archive">بایگانی‌شده</Tag> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Screen>
  );
}
