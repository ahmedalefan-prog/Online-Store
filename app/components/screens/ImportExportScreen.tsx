"use client";
// S29 Import / Export: Excel import with preview and per-row errors, export to Excel. The file itself is mocked.
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { DetailHeader, Screen } from "@/components/Shell";
import { Badge, BigFigure, Button, Chip, Digits, InfoCard, Money, Notice, Panel, Section, Segmented, Sep, StripCard, Switch, Tag } from "@/components/ui";
import { useActions, useData } from "@/lib/data/store";
import { IMPORT_FILE, IMPORT_ROWS, type ImportRow } from "@/lib/fixtures/importFile";
import { vid } from "@/lib/fixtures/products";
import { useQ, useSession } from "@/lib/session";
import type { Product, Variant } from "@/lib/types";

type Tab = "import" | "export";
type Dataset = "products" | "stock" | "orders" | "customers" | "payments" | "purchases" | "expenses";

export function ImportExportScreen() {
  const { tr } = useSession();
  const q = useQ();
  const [tab, setTab] = useState<Tab>(q.get("tab") === "export" ? "export" : "import");
  return (
    <Screen header={<DetailHeader title={tr("ورود / خروج اکسل")} backHref="/more" />}>
      <Section>
        <Segmented label={tr("ورود یا خروج")} value={tab} onChange={setTab} options={[{ value: "import", label: tr("ورود از اکسل") }, { value: "export", label: tr("خروجی اکسل") }]} />
      </Section>
      {tab === "import" ? <ImportTab /> : <ExportTab />}
    </Screen>
  );
}

function errorText(r: ImportRow, tr: (s: string, p?: Record<string, string | number>) => string, id: (s: string) => string) {
  switch (r.error) {
    case "price": return tr("قیمت فروش خالی است");
    case "category": return tr("دستهٔ «{c}» وجود ندارد", { c: r.detail ?? r.category });
    case "size": return tr("سایز {s} در دستهٔ {c} نیست", { s: id(r.detail ?? r.size), c: r.category });
    case "barcode": return tr("این بارکد برای محصول دیگری ثبت شده");
    default: return "";
  }
}

function ImportTab() {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const data = useData();
  const actions = useActions();
  const state = q.get("state");
  const [template, setTemplate] = useState(false);
  const [loaded, setLoaded] = useState(state === "preview" || state === "errors-only" || state === "done");
  const [onlyErrors, setOnlyErrors] = useState(state === "errors-only");
  const [done, setDone] = useState<{ products: number; variants: number } | null>(state === "done" ? { products: 3, variants: 6 } : null);

  const rows = IMPORT_ROWS;
  const ok = rows.filter((r) => !r.error);
  const bad = rows.filter((r) => r.error);
  const shown = onlyErrors ? bad : rows;

  function doImport() {
    const byName = new Map<string, ImportRow[]>();
    for (const r of ok) byName.set(r.name, [...(byName.get(r.name) ?? []), r]);
    let next = data.products.length;
    const items: Product[] = [];
    for (const [name, rs] of byName) {
      next += 1;
      const id = `p-${String(next).padStart(3, "0")}`;
      const cat = data.categories.find((c) => c.name === rs[0].category);
      const variants: Variant[] = rs.map((r, k) => ({ id: vid(id, r.size, r.color), productId: id, size: r.size, color: r.color, barcode: r.barcode ?? `2000008${String(next).padStart(2, "0")}${String(k + 1).padStart(3, "0")}1`, onHand: r.qty, reserved: 0, threshold: 2 }));
      items.push({ id, name, categoryId: cat?.id ?? "", price: rs[0].price ?? 0, avgCost: 0, colors: [...new Set(rs.map((r) => r.color))], sizes: [...new Set(rs.map((r) => r.size))], defaultThreshold: 2, variants });
    }
    actions.importProducts(items);
    setDone({ products: items.length, variants: ok.length });
    toast(tr("{n} محصول وارد شد", { n: fmt.id(items.length) }));
  }

  if (done) {
    return (
      <Section>
        <Panel className="flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Badge icon="check" tone="green" size={48} />
          <p className="text-base font-semibold">{tr("{p} محصول با {v} تنوع وارد شد", { p: fmt.id(done.products), v: fmt.id(done.variants) })}</p>
          <p className="text-sm text-muted">{tr("ردیف‌های خطادار ({n}) وارد نشد. فایل را اصلاح کنید و دوباره وارد کنید.", { n: fmt.id(bad.length) })}</p>
          <div className="flex flex-wrap justify-center gap-2"><Button href="/products">{tr("مشاهدهٔ محصولات")}</Button><Button variant="secondary" onClick={() => { setDone(null); setLoaded(false); }}>{tr("فایل دیگر")}</Button></div>
        </Panel>
      </Section>
    );
  }

  return (
    <>
      <Section title={tr("قالب فایل")}>
        <Panel className="space-y-3 p-4">
          <p className="text-sm">{tr("ستون‌ها به این ترتیب باشند: نام، دسته، سایز، رنگ، قیمت فروش، تعداد، بارکد (اختیاری). هر ردیف یک سایز و رنگ است.")}</p>
          <Button variant="secondary" icon={template ? "check" : "download"} onClick={() => { setTemplate(true); toast(tr("قالب اکسل آماده شد (نمونه)")); }}>{template ? tr("قالب دانلود شد: products-template.xlsx") : tr("دانلود قالب اکسل")}</Button>
        </Panel>
      </Section>
      <Section title={tr("انتخاب فایل")}>
        {loaded ? (
          <Panel className="flex items-center gap-3 p-3">
            <Badge icon="file" tone="green" />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold" dir="ltr">{IMPORT_FILE.name}</span><span className="block text-sm text-muted">{tr("{n} ردیف", { n: fmt.id(rows.length) })}<Sep />{tr("{n} کیلوبایت", { n: fmt.id(IMPORT_FILE.sizeKb) })}</span></span>
            <Button size="sm" variant="ghost" onClick={() => { setLoaded(false); setOnlyErrors(false); }}>{tr("تغییر فایل")}</Button>
          </Panel>
        ) : (
          <button type="button" onClick={() => setLoaded(true)} className="flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted bg-panel px-4 py-5 text-center font-semibold text-blue-text hover:bg-soft active:bg-line">
            <Icon name="file" size={32} />
            {tr("انتخاب فایل اکسل (xlsx)")}
            <span className="text-sm font-normal text-muted">{tr("در نسخهٔ نمونه، یک فایل آماده بارگذاری می‌شود.")}</span>
          </button>
        )}
      </Section>

      {loaded ? (
        <>
          <Section title={tr("پیش‌نمایش")}>
            <StripCard strip={bad.length > 0 ? "orange" : "green"} pad="px-4 py-4">
              <div className="grid grid-cols-2 gap-3">
                <BigFigure size="big" caption={tr("ردیف درست")}><bdi className="text-green-text">{fmt.id(ok.length)}</bdi></BigFigure>
                <BigFigure size="big" caption={tr("ردیف دارای خطا")}><bdi className={bad.length ? "text-danger" : ""}>{fmt.id(bad.length)}</bdi></BigFigure>
              </div>
            </StripCard>
            <div className="mt-2 flex gap-2" role="group" aria-label={tr("فیلتر ردیف‌ها")}>
              <Chip selected={!onlyErrors} onClick={() => setOnlyErrors(false)}>{tr("همه ({n})", { n: fmt.id(rows.length) })}</Chip>
              <Chip selected={onlyErrors} icon="alert" onClick={() => setOnlyErrors(true)}>{tr("فقط خطادار ({n})", { n: fmt.id(bad.length) })}</Chip>
            </div>
          </Section>
          <Section>
            <ul className="divide-y divide-line overflow-hidden card">
              {shown.map((r) => (
                <li key={r.row} className={`flex gap-3 px-3 py-2.5 ${r.error ? "bg-danger-soft" : ""}`}>
                  <span className="mt-0.5 flex size-8 shrink-0 flex-col items-center justify-center rounded-full bg-soft text-xs font-semibold" aria-label={tr("ردیف {n}", { n: fmt.id(r.row) })}><bdi>{fmt.id(r.row)}</bdi></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.name}</span>
                    <span className="block text-sm text-muted">{r.category}<Sep />{fmt.id(r.size)} {r.color}<Sep />{t("c.piece", { n: fmt.id(r.qty) })}</span>
                    <span className="block text-sm">{r.price ? <Money v={r.price} /> : <span className="text-danger">—</span>}{r.barcode ? <><Sep /><Digits v={r.barcode} className="text-muted" /></> : null}</span>
                    {r.error ? <span className="mt-1 flex items-start gap-1 text-sm font-medium text-danger"><Icon name="alert" size={16} className="mt-1 shrink-0" />{errorText(r, tr, fmt.id)}</span> : null}
                  </span>
                  <span className="self-start">{r.error ? <Tag tone="danger" icon="x">{tr("وارد نمی‌شود")}</Tag> : <Tag tone="ok" icon="check">{tr("درست")}</Tag>}</span>
                </li>
              ))}
            </ul>
          </Section>
          <Section>
            <div className="space-y-2">
              {bad.length > 0 ? <Notice tone="warn">{tr("ردیف‌های خطادار وارد نمی‌شوند و چیزی خراب نمی‌شود. می‌توانید فایل را اصلاح و دوباره وارد کنید.")}</Notice> : null}
              <Button full size="lg" icon="download" disabled={ok.length === 0} onClick={doImport}>{tr("وارد کردن {n} ردیف درست", { n: fmt.id(ok.length) })}</Button>
              {bad.length > 0 ? <Button full variant="secondary" onClick={() => toast(tr("فایل خطاها آماده شد (نمونه)"))}>{tr("دانلود فایل خطاها")}</Button> : null}
            </div>
          </Section>
        </>
      ) : null}
    </>
  );
}

function ExportTab() {
  const { tr, fmt, privacy, toast } = useSession();
  const data = useData();
  const q = useQ();
  const [made, setMade] = useState<Partial<Record<Dataset, string>>>(q.get("state") === "ready" ? { products: "products-1405-09-08.xlsx" } : {});
  const [costs, setCosts] = useState(false);
  const payments = data.orders.reduce((s, o) => s + o.payments.length, 0);
  const sets: { id: Dataset; label: string; n: number; sensitive?: boolean }[] = [
    { id: "products", label: tr("محصولات"), n: data.products.length },
    { id: "stock", label: tr("موجودی هر تنوع"), n: data.products.reduce((s, p) => s + p.variants.length, 0) },
    { id: "orders", label: tr("سفارش‌ها"), n: data.orders.length },
    { id: "customers", label: tr("مشتریان"), n: data.customers.length },
    { id: "payments", label: tr("پرداخت‌ها"), n: payments },
    { id: "expenses", label: tr("هزینه‌ها"), n: data.expenses.length },
    { id: "purchases", label: tr("خریدها"), n: data.purchases.length, sensitive: true },
  ];
  const make = (id: Dataset) => { setMade((m) => ({ ...m, [id]: `${id}-1405-09-08.xlsx` })); toast(tr("فایل اکسل آماده شد (نمونه)")); };
  return (
    <>
      <Section>
        {privacy ? (
          <Notice icon="lock">{tr("حریم خصوصی روشن است: ستون‌های بها و سود در هیچ فایلی نمی‌آید و خروجی خریدها بسته است.")}</Notice>
        ) : (
          <Panel className="px-4 py-2"><Switch checked={costs} onChange={setCosts} label={tr("افزودن ستون‌های بهای تمام‌شده و سود")} /><p className="pb-2 text-sm text-muted">{costs ? tr("فایل‌ها بها و سود را دارند؛ فقط برای خودتان نگه دارید.") : tr("به‌طور پیش‌فرض بها و سود در فایل‌ها نیست.")}</p></Panel>
        )}
      </Section>
      <Section title={tr("چه چیزی خروجی بگیریم؟")}>
        <ul className="divide-y divide-line overflow-hidden card">
          {sets.map((d) => {
            const locked = d.sensitive && privacy;
            const file = made[d.id];
            return (
              <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
                <Badge icon={file ? "check" : locked ? "lock" : "file"} tone={file ? "green" : "neutral"} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{d.label}</span>
                  <span className="block truncate text-sm text-muted">{file ? <bdi dir="ltr">{file}</bdi> : locked ? tr("برای خروجی، حریم خصوصی را خاموش کنید") : tr("{n} ردیف", { n: fmt.id(d.n) })}</span>
                </span>
                {file ? <Button size="sm" variant="secondary" icon="share" onClick={() => toast(tr("برگهٔ اشتراک‌گذاری باز می‌شود (نمونه)"))}>{tr("ارسال")}</Button> : <Button size="sm" disabled={!!locked} onClick={() => make(d.id)}>{tr("خروجی {label}", { label: d.label })}</Button>}
              </li>
            );
          })}
        </ul>
      </Section>
      <Section>
        <InfoCard title={tr("برای گزارش فروش و سود")}><p className="pb-1 text-sm text-muted">{tr("خروجی گزارش‌ها از صفحهٔ گزارش‌ها گرفته می‌شود.")} <Link href="/reports" className="inline-flex min-h-11 items-center font-semibold text-blue-text underline">{tr("رفتن به گزارش‌ها")}</Link></p></InfoCard>
      </Section>
    </>
  );
}
