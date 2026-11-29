"use client";
import { useEffect, useRef, useState } from "react";
import { Barcode } from "@/components/Barcode";
import { Icon } from "@/components/Icon";
import { VariantPicker } from "@/components/Pickers";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Notice, Panel, Section, Stepper, Sep } from "@/components/ui";
import { useRepo, type Repo } from "@/lib/data/provider";
import type { ProductRow, VariantRow } from "@/lib/db/repositories/catalog";
import { useQ, useSession } from "@/lib/session";

type Phase = "idle" | "printing" | "unreachable" | "paper-out" | "done";
/** A label row keeps what the label shows, so the preview needs no table. */
type Item = { variantId: string; copies: number; name: string; size: string; color: string; price: number; barcode: string };
const itemOf = (name: string, v: VariantRow, copies: number): Item => ({ variantId: v.id, copies, name, size: v.size, color: v.color, price: v.unitPrice, barcode: v.barcode });
async function purchaseItems(r: Repo): Promise<Item[]> {
  const [last] = await r.purchases.listPurchases({ limit: 1 });
  const p = last ? await r.purchases.getPurchase(last.id) : null;
  if (!p) return [];
  const vs = await Promise.all(p.lines.map((l) => r.catalog.getVariant(l.variantId)));
  return p.lines.flatMap((l, i) => (vs[i] ? [itemOf(l.productName, vs[i]!, l.qty)] : []));
}
async function productItems(r: Repo, id: string): Promise<Item[]> {
  const p: ProductRow | null = await r.catalog.getProduct(id);
  return (p?.variants.filter((v) => !v.archived).slice(0, 3) ?? []).map((v) => itemOf(p!.name, v, 1));
}

export function LabelsScreen() {
  const { tr, fmt, invFmt: f, settings, toast } = useSession();
  const q = useQ();
  const repo = useRepo();
  const productParam = q.get("product");
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(!(productParam || q.get("from") === "purchase"));
  useEffect(() => {
    if (loaded) return;
    let alive = true;
    (productParam ? productItems(repo, productParam) : purchaseItems(repo)).then((res) => { if (alive) { setItems(res); setLoaded(true); } }, () => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [loaded, productParam, repo]);
  const [sel, setSel] = useState(0);
  const [pick, setPick] = useState(false);
  const total = items.reduce((s, i) => s + i.copies, 0);
  const startPhase: Phase = "idle";
  const [phase, setPhase] = useState<Phase>(startPhase);
  const [count, setCount] = useState(0);
  const [running, setRunning] = useState(false);
  const [pdf, setPdf] = useState(false);
  const ref = useRef(count);
  const noPrinter = !settings.printer;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const next = ref.current + 1;
      ref.current = next;
      setCount(next);
      if (next >= total) { setRunning(false); setPhase("done"); }
    }, 350);
    return () => clearInterval(id);
  }, [running, total]);

  const start = (from: number) => { ref.current = from; setCount(from); setPhase("printing"); setRunning(true); };
  const cancel = () => { setRunning(false); setPhase("idle"); setCount(0); ref.current = 0; };

  const cur = items[Math.min(sel, items.length - 1)];
  const cv = cur ?? null;
  const source = q.get("from") === "purchase" ? tr("از خرید {total} عدد {name}", { total: fmt.id(total), name: items[0]?.name ?? "" }) : productParam ? tr("از صفحهٔ محصول") : tr("انتخاب دستی");
  const reason = items.length === 0 ? tr("کالایی انتخاب نشده؛ یک کالا اضافه کنید") : noPrinter ? tr("چاپگری جفت نشده است") : "";

  const bar = phase === "idle" ? (
    <div className="space-y-2">
      <Button full size="lg" icon="printer" disabled={!!reason} onClick={() => start(0)}>{tr("چاپ {total} برچسب", { total: fmt.id(total) })}</Button>
      {reason ? <p className="text-center text-sm font-normal text-muted" role="status">{reason}</p> : null}
      <Button full variant="secondary" icon="file" disabled={items.length === 0} onClick={() => setPdf(true)}>{tr("ساخت PDF برچسب‌ها")}</Button>
    </div>
  ) : (
    <div className="space-y-2">
      {phase === "printing" ? (
              <>
                <p className="font-semibold" role="status">{tr("چاپ شد {count} از {total}", { count: fmt.id(count), total: fmt.id(total) })}</p>
                <div className="h-3 overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} aria-label={tr("پیشرفت چاپ")}><div className="h-full bg-accent" style={{ width: `${(count / Math.max(total, 1)) * 100}%` }} /></div>
                <Button full variant="secondary" onClick={cancel}>{tr("انصراف از چاپ")}</Button>
              </>
            ) : phase === "unreachable" || phase === "paper-out" ? (
              <>
                <Notice tone="danger">{phase === "unreachable" ? tr("چاپگر در دسترس نیست — آن را روشن کنید و تا ۵ متر نزدیک بیاورید") : tr("کاغذ برچسب تمام شد؛ رول جدید بگذارید")}</Notice>
                <p className="text-sm text-muted" role="status">{tr("چاپ شد {count} از {total}", { count: fmt.id(count), total: fmt.id(total) })}</p>
                <div className="flex gap-2"><Button full size="lg" onClick={() => start(count)}>{tr("ادامه از برچسب {count}", { count: fmt.id(count + 1) })}</Button><Button variant="secondary" size="lg" onClick={cancel}>{tr("انصراف")}</Button></div>
              </>
            ) : (
              <>
                <Notice icon="check">{tr("{total} برچسب چاپ شد", { total: fmt.id(total) })}</Notice>
                <div className="flex gap-2"><Button full onClick={cancel}>{tr("چاپ دوباره")}</Button><Button href="/more" variant="secondary">{tr("پایان")}</Button></div>
              </>
            )}
    </div>
  );

  return (
    <Screen header={<DetailHeader title={tr("چاپ برچسب")} backHref="/more" />}
      bar={bar}
      barHeight={phase === "idle" ? "11rem" : "10rem"}>
      <Section><p className="text-sm text-muted">{source}</p></Section>

      <Section title={tr("پیش‌نمایش (۴۰ × ۳۰ میلی‌متر)")}>
        {cv ? (
          <div className="mx-auto w-64 rounded-md border-2 border-ink bg-white p-3 text-center" style={{ aspectRatio: "4 / 3" }}>
            <p className="text-xs font-semibold">{settings.shopName}</p>
            <p className="truncate text-[13px] font-semibold">{cv.name}</p>
            <p className="text-xs">{tr("سایز")} <bdi>{f.id(cv.size)}</bdi><Sep />{cv.color}</p>
            <p className="my-0.5 text-base font-semibold"><bdi>{f.money(cv.price)}</bdi></p>
            <Barcode code={cv.barcode} height={34} />
            <p className="text-[10px] tracking-widest" dir="ltr">{cv.barcode}</p>
          </div>
        ) : <p className="rounded-xl border border-dashed border-line bg-panel py-10 text-center text-muted">{tr("برای دیدن برچسب، یک کالا اضافه کنید")}</p>}
      </Section>

      <Section title={tr("کالاها و تعداد")} action={<Button size="sm" icon="plus" onClick={() => setPick(true)}>{tr("افزودن کالا")}</Button>}>
        {items.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-6 text-center text-muted">{tr("هنوز کالایی اضافه نشده")}</p> : (
          <ul className="divide-y divide-line overflow-hidden card">
            {items.map((it, i) => {
              return (
                <li key={it.variantId} className={`flex items-center gap-2 px-3 py-2 ${i === sel ? "bg-accent-soft" : ""}`}>
                  <button type="button" onClick={() => setSel(i)} aria-pressed={i === sel} className="min-h-11 min-w-0 flex-1 text-start">
                    <span className="block truncate font-semibold">{it.name}</span>
                    <span className="text-sm text-muted"><bdi>{fmt.id(it.size)}</bdi><Sep />{it.color}</span>
                  </button>
                  <Stepper label={tr("تعداد برچسب {name}", { name: it.name })} value={it.copies} min={1} max={99} onChange={(c) => setItems(items.map((x, k) => (k === i ? { ...x, copies: c } : x)))} />
                  <button type="button" aria-label={tr("حذف {name}", { name: it.name })} onClick={() => setItems(items.filter((_, k) => k !== i))} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={tr("چاپگر")}>
        <Panel className="flex items-center gap-3 p-4">
          <Icon name="printer" className="text-muted" />
          <span className="min-w-0 flex-1 font-semibold">{noPrinter ? tr("چاپگر: متصل نیست") : <>{tr("چاپگر:")} <bdi dir="ltr">{settings.printer}</bdi><Sep />{tr("متصل")}</>}</span>
          {noPrinter ? <Button size="sm" href="/settings">{tr("جفت‌کردن چاپگر")}</Button> : null}
        </Panel>
        {noPrinter ? <p className="mt-2 text-sm text-muted">{tr("چاپگری جفت نشده است.")}</p> : <p className="mt-2 text-sm text-muted">{tr("چاپ بلوتوث در نمونهٔ آزمایشی شبیه‌سازی شده است.")}</p>}
      </Section>

      <VariantPicker open={pick} onClose={() => setPick(false)} hideStock onPick={(p, v) => setItems((it) => (it.some((x) => x.variantId === v.id) ? it : [...it, itemOf(p.name, v, 1)]))} />
      <Sheet open={pdf} onClose={() => setPdf(false)} title={tr("PDF برچسب‌ها")} footer={<Button full size="lg" onClick={() => { setPdf(false); toast(tr("PDF برچسب‌ها آماده شد")); }}>{tr("ذخیرهٔ PDF")}</Button>}>
        <div className="space-y-3 pt-2">
          <p className="text-sm text-muted">{tr("صفحهٔ A4 با")} {fmt.id(total)}  {tr("برچسب؛ برای چاپ با هر چاپگری.")}</p>
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-line bg-surface p-2">
            {items.slice(0, 2).flatMap((it) => Array.from({ length: 3 }, (_, k) => ({ it, k }))).map(({ it, k }) => {
              return <div key={`${it.variantId}-${k}`} className="rounded border border-ink bg-white p-1 text-center text-[9px] leading-tight"><p className="truncate font-semibold">{it.name}</p><p><bdi>{f.id(it.size)}</bdi><Sep />{it.color}</p><p className="font-semibold">{f.money(it.price)}</p></div>;
            })}
          </div>
        </div>
      </Sheet>
    </Screen>
  );
}
