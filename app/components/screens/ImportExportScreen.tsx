"use client";
// S29 Import / Export: Excel import with preview and per-row errors, export to Excel. The file itself is mocked.
import Link from "next/link";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { DetailHeader, Screen } from "@/components/Shell";
import { useErrorText } from "@/components/errors";
import { Badge, BigFigure, Button, Chip, Digits, InfoCard, Money, Notice, Panel, Section, Segmented, Sep, StripCard, Switch, Tag } from "@/components/ui";
import { useRepo, useRun } from "@/lib/data/provider";
import type { Repo } from "@/lib/data/provider";
import type { ProductInput } from "@/lib/db/repositories/catalog";
import { isoToSolar, tehranDate } from "@/lib/domain/dates";
import { buildXlsx, readXlsx, type Cell } from "@/lib/excel";
import { toLatinDigits } from "@/lib/format";
import { pickBackupFile, shareBackup } from "@/lib/native/backup-files";
import { isNative } from "@/lib/native/platform";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";

type ImportError = "name" | "color" | "qty" | "price" | "category" | "size" | "barcode";
type ImportRow = { row: number; name: string; category: string; size: string; color: string; price: number | null; qty: number; barcode?: string; error?: ImportError; detail?: string };

/** Web: a plain file input (the backup picker only accepts .zip); Android: the system document picker. */
function pickSpreadsheet(): Promise<{ bytes: Uint8Array; name: string } | null> {
  if (isNative()) return pickBackupFile().then((b) => (b ? { bytes: b, name: "products.xlsx" } : null));
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try { resolve({ bytes: new Uint8Array(await f.arrayBuffer()), name: f.name }); } catch (e) { reject(e); }
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

type Tab = "import" | "export";
type Dataset = "products" | "stock" | "orders" | "customers" | "payments" | "purchases" | "expenses";
// i18n:keep the spreadsheet files are always Persian, like the invoice
const FILE_WORDS = { error: "خطا", credit: "اعتبار", yes: "بله", avgCost: "بهای میانگین" };
// i18n:keep
const TEMPLATE_HEAD = ["نام", "دسته", "سایز", "رنگ", "قیمت فروش", "تعداد", "بارکد"];
// i18n:keep
const TEMPLATE_SAMPLE: Cell[] = ["کت کتان", "مانتو", "M", "مشکی", 3_400_000, 5, ""];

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
    case "name": return tr("نام خالی است");
    case "color": return tr("رنگ خالی است");
    case "qty": return tr("تعداد باید عدد صحیح باشد");
    default: return "";
  }
}

function ImportTab() {
  const { tr, t, fmt, toast } = useSession();
  const repo = useRepo();
  const run = useRun();
  const errText = useErrorText();
  const [file, setFile] = useState<{ name: string; kb: number } | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [cats, setCats] = useState<Map<string, string>>(new Map());
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [done, setDone] = useState<{ products: number; variants: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const loaded = file !== null;
  const ok = rows.filter((r) => !r.error);
  const bad = rows.filter((r) => r.error);
  const shown = onlyErrors ? bad : rows;

  async function downloadTemplate() {
    await shareBackup(buildXlsx([TEMPLATE_HEAD, TEMPLATE_SAMPLE], "products"), "products-template.xlsx", tr("قالب اکسل"));
  }
  async function choose() {
    setProblem("");
    let picked: { bytes: Uint8Array; name: string } | null;
    try { picked = await pickSpreadsheet(); } catch { setProblem(tr("فایل خوانده نشد.")); return; }
    if (!picked) return;
    let sheet: string[][];
    try { sheet = readXlsx(picked.bytes); } catch { setProblem(tr("این فایل، فایل اکسل (xlsx) معتبر نیست.")); return; }
    const categories = await repo.catalog.listCategories();
    const byName = new Map(categories.map((c) => [c.name, c.id]));
    const seen = new Set<string>();
    const out: ImportRow[] = [];
    for (const [i, r] of sheet.slice(1).entries()) {
      if (r.every((c) => !c?.trim())) continue;
      const [name, category, size, color, priceT, qtyT, barcodeT] = [0, 1, 2, 3, 4, 5, 6].map((k) => (r[k] ?? "").trim());
      const price = priceT ? Number(toLatinDigits(priceT).replace(/[,٬\s]/g, "")) : null;
      const qty = qtyT ? Number(toLatinDigits(qtyT)) : 0;
      const barcode = toLatinDigits(barcodeT) || undefined;
      const row: ImportRow = { row: i + 2, name, category, size, color, price: price !== null && Number.isFinite(price) ? price : null, qty, barcode };
      const cat = categories.find((c) => c.name === category);
      if (!name) row.error = "name";
      else if (!cat) { row.error = "category"; row.detail = category; }
      else if (!size || !cat.sizes.includes(size)) { row.error = "size"; row.detail = size; }
      else if (!color) row.error = "color";
      else if (!Number.isInteger(qty) || qty < 0) row.error = "qty";
      else if (!row.price) row.error = "price";
      else if (barcode) {
        const hit = await repo.catalog.findByBarcode(barcode);
        if (seen.has(barcode) || (hit && hit.product.name !== name)) row.error = "barcode";
        seen.add(barcode);
      }
      out.push(row);
    }
    setCats(byName);
    setRows(out);
    setOnlyErrors(false);
    setFile({ name: picked.name, kb: Math.max(1, Math.round(picked.bytes.length / 1024)) });
  }

  async function doImport() {
    const groups = new Map<string, ImportRow[]>();
    for (const r of ok) groups.set(`${r.category}|${r.name}`, [...(groups.get(`${r.category}|${r.name}`) ?? []), r]);
    const items: ProductInput[] = [...groups.values()].map((rs) => ({
      name: rs[0].name, categoryId: cats.get(rs[0].category) ?? "", price: rs[0].price ?? 0,
      variants: rs.map((r) => ({ size: r.size, color: r.color, barcode: r.barcode, onHand: r.qty, priceOverride: r.price !== rs[0].price ? r.price : null })),
    }));
    setBusy(true);
    setProblem("");
    const res = await run((x) => x.catalog.importProducts(items));
    setBusy(false);
    if (!res.ok) { setProblem(errText(res.error)); return; }
    setDone({ products: res.value.created, variants: res.value.variants });
    toast(tr("{n} محصول وارد شد", { n: fmt.id(res.value.created) }));
  }
  async function downloadErrors() {
    const head = [...TEMPLATE_HEAD, FILE_WORDS.error];
    await shareBackup(buildXlsx([head, ...bad.map((r) => [r.name, r.category, r.size, r.color, r.price, r.qty, r.barcode ?? "", errorText(r, tr, fmt.id)] as Cell[])], "errors"), "import-errors.xlsx", tr("فایل خطاها"));
  }

  if (done) {
    return (
      <Section>
        <Panel className="flex flex-col items-center gap-3 px-5 py-8 text-center">
          <Badge icon="check" tone="green" size={48} />
          <p className="text-base font-semibold">{tr("{p} محصول با {v} تنوع وارد شد", { p: fmt.id(done.products), v: fmt.id(done.variants) })}</p>
          <p className="text-sm text-muted">{tr("ردیف‌های خطادار ({n}) وارد نشد. فایل را اصلاح کنید و دوباره وارد کنید.", { n: fmt.id(bad.length) })}</p>
          <div className="flex flex-wrap justify-center gap-2"><Button href="/products">{tr("مشاهدهٔ محصولات")}</Button><Button variant="secondary" onClick={() => { setDone(null); setFile(null); setRows([]); }}>{tr("فایل دیگر")}</Button></div>
        </Panel>
      </Section>
    );
  }

  return (
    <>
      <Section title={tr("قالب فایل")}>
        <Panel className="space-y-3 p-4">
          <p className="text-sm">{tr("ستون‌ها به این ترتیب باشند: نام، دسته، سایز، رنگ، قیمت فروش، تعداد، بارکد (اختیاری). هر ردیف یک سایز و رنگ است.")}</p>
          <Button variant="secondary" icon="download" onClick={() => void downloadTemplate()}>{tr("دانلود قالب اکسل")}</Button>
        </Panel>
      </Section>
      <Section title={tr("انتخاب فایل")}>
        {loaded ? (
          <Panel className="flex items-center gap-3 p-3">
            <Badge icon="file" tone="green" />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold" dir="ltr">{file?.name}</span><span className="block text-sm text-muted">{tr("{n} ردیف", { n: fmt.id(rows.length) })}<Sep />{tr("{n} کیلوبایت", { n: fmt.id(file?.kb ?? 0) })}</span></span>
            <Button size="sm" variant="ghost" onClick={() => void choose()}>{tr("تغییر فایل")}</Button>
          </Panel>
        ) : (
          <button type="button" onClick={() => void choose()} className="flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted bg-panel px-4 py-5 text-center font-semibold text-blue-text hover:bg-soft active:bg-line">
            <Icon name="file" size={32} />
            {tr("انتخاب فایل اکسل (xlsx)")}
            <span className="text-sm font-normal text-muted">{tr("فایل را با قالب بالا بسازید؛ پیش از ورود، پیش‌نمایش و خطاها را می‌بینید.")}</span>
          </button>
        )}
        {problem ? <div className="pt-2"><Notice tone="danger">{problem}</Notice></div> : null}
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
                    {r.error ? <span className="mt-1 flex items-start gap-1 text-sm font-fig text-danger"><Icon name="alert" size={16} className="mt-1 shrink-0" />{errorText(r, tr, fmt.id)}</span> : null}
                  </span>
                  <span className="self-start">{r.error ? <Tag tone="danger" icon="x">{tr("وارد نمی‌شود")}</Tag> : <Tag tone="ok" icon="check">{tr("درست")}</Tag>}</span>
                </li>
              ))}
            </ul>
          </Section>
          <Section>
            <div className="space-y-2">
              {bad.length > 0 ? <Notice tone="warn">{tr("ردیف‌های خطادار وارد نمی‌شوند و چیزی خراب نمی‌شود. می‌توانید فایل را اصلاح و دوباره وارد کنید.")}</Notice> : null}
              <Button full size="lg" icon="download" loading={busy} disabled={ok.length === 0} onClick={() => void doImport()}>{tr("وارد کردن {n} ردیف درست", { n: fmt.id(ok.length) })}</Button>
              {bad.length > 0 ? <Button full variant="secondary" onClick={() => void downloadErrors()}>{tr("دانلود فایل خطاها")}</Button> : null}
            </div>
          </Section>
        </>
      ) : null}
    </>
  );
}

// i18n:keep column headings of the exported files (always Persian)
const HEADS: Record<Dataset, string[]> = {
  products: ["نام", "دسته", "سایز", "رنگ", "قیمت فروش", "موجودی", "بارکد"],
  stock: ["نام", "سایز", "رنگ", "موجودی", "رزرو", "قابل فروش", "حد هشدار", "بارکد"],
  orders: ["شماره", "تاریخ", "مشتری", "منبع", "وضعیت", "پرداخت", "جمع", "پرداخت‌شده", "باقی‌مانده"],
  customers: ["نام", "تلفن", "شهر", "بدهی", FILE_WORDS.credit],
  payments: ["سفارش", "تاریخ", "روش", "مبلغ", "بازپرداخت", "باطل"],
  expenses: ["تاریخ", "دسته", "مبلغ", "روش", "یادداشت", "باطل"],
  purchases: ["شماره", "تاریخ", "تأمین‌کننده", "روش", "هزینهٔ جانبی", "جمع"],
};

/** Reads one dataset page by page (nothing is held but the rows of the file being made). */
async function collect(r: Repo, id: Dataset, costs: boolean, label: (k: Key) => string): Promise<Cell[][]> {
  const out: Cell[][] = [];
  const sol = (d: string) => isoToSolar(d);
  if (id === "products" || id === "stock") {
    const cats = new Map((await r.catalog.listCategories({ includeArchived: true })).map((c) => [c.id, c.name]));
    for (let after: { name: string; id: string } | undefined; ;) {
      const page = await r.catalog.listProducts({ after, limit: 100 });
      for (const it of page) {
        const p = await r.catalog.getProduct(it.id);
        for (const v of p?.variants ?? []) {
          out.push(id === "products"
            ? [it.name, cats.get(it.categoryId) ?? "", v.size, v.color, v.unitPrice, v.onHand, v.barcode, ...(costs ? [v.avgCost] : [])]
            : [it.name, v.size, v.color, v.onHand, v.reserved, v.available, v.threshold, v.barcode]);
        }
      }
      if (page.length < 100) break;
      after = { name: page[page.length - 1].name, id: page[page.length - 1].id };
    }
  } else if (id === "orders" || id === "payments") {
    for (let before: number | undefined; ;) {
      const page = await r.orders.listOrders({ tab: "all", before, limit: 200 });
      for (const o of page) {
        if (id === "orders") out.push([o.number, sol(o.date), o.customerName ?? "", label(`src.${o.source}` as Key), label(`st.${o.status}` as Key), o.payStatus ? label(`pay.${o.payStatus}` as Key) : "", o.total, o.paid, o.remaining]);
        else for (const p of (await r.orders.getOrder(o.number))?.payments ?? []) out.push([o.number, sol(p.date), p.method === "store_credit" ? FILE_WORDS.credit : label(`m.${p.method}` as Key), p.amount, p.refund ? FILE_WORDS.yes : "", p.void ? p.void.reason : ""]);
      }
      if (page.length < 200) break;
      before = page[page.length - 1].number;
    }
  } else if (id === "customers") {
    for (let after: { name: string; id: string } | undefined; ;) {
      const page = await r.parties.listCustomers({ after, limit: 200 });
      for (const c of page) out.push([c.name, c.phone ?? "", c.city ?? "", c.debt, c.credit]);
      if (page.length < 200) break;
      after = { name: page[page.length - 1].name, id: page[page.length - 1].id };
    }
  } else if (id === "expenses") {
    for (const e of await r.expenses.listExpenses({ includeVoid: true, limit: 100_000 })) out.push([sol(e.date), e.category, e.amount, label(`m.${e.method}` as Key), e.note, e.void ?? ""]);
  } else {
    for (let before: number | undefined; ;) {
      const page = await r.purchases.listPurchases({ before, limit: 200 });
      for (const p of page) out.push([p.number, sol(p.date), p.supplierName ?? "", label(`m.${p.method}` as Key), p.extra, p.total]);
      if (page.length < 200) break;
      before = page[page.length - 1].number;
    }
  }
  return out;
}

function ExportTab() {
  const { tr, t, fmt, privacy, toast } = useSession();
  const repo = useRepo();
  const [made, setMade] = useState<Partial<Record<Dataset, { name: string; n: number }>>>({});
  const [busy, setBusy] = useState<Dataset | null>(null);
  const [failed, setFailed] = useState(false);
  const [costs, setCosts] = useState(false);
  const files = useRef(new Map<Dataset, Uint8Array>());
  const sets: { id: Dataset; label: string; sensitive?: boolean }[] = [
    { id: "products", label: tr("محصولات") },
    { id: "stock", label: tr("موجودی هر تنوع") },
    { id: "orders", label: tr("سفارش‌ها") },
    { id: "customers", label: tr("مشتریان") },
    { id: "payments", label: tr("پرداخت‌ها") },
    { id: "expenses", label: tr("هزینه‌ها") },
    { id: "purchases", label: tr("خریدها"), sensitive: true },
  ];
  async function make(id: Dataset) {
    setBusy(id);
    setFailed(false);
    try {
      const withCosts = costs && !privacy && id === "products";
      const body = await collect(repo, id, withCosts, (k) => t(k));
      const head = HEADS[id].concat(withCosts ? [FILE_WORDS.avgCost] : []);
      const bytes = buildXlsx([head, ...body], id);
      const name = `${id}-${tehranDate(new Date())}.xlsx`;
      files.current.set(id, bytes);
      setMade((m) => ({ ...m, [id]: { name, n: body.length } }));
      await shareBackup(bytes, name, tr("خروجی اکسل"));
      toast(tr("فایل اکسل آماده شد"));
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }
  async function send(id: Dataset) {
    const bytes = files.current.get(id);
    const f = made[id];
    if (bytes && f) await shareBackup(bytes, f.name, tr("خروجی اکسل"));
  }
  return (
    <>
      <Section>
        {privacy ? (
          <Notice icon="lock">{tr("حریم خصوصی روشن است: ستون‌های بها و سود در هیچ فایلی نمی‌آید و خروجی خریدها بسته است.")}</Notice>
        ) : (
          <Panel className="px-4 py-2"><Switch checked={costs} onChange={setCosts} label={tr("افزودن ستون‌های بهای تمام‌شده و سود")} /><p className="pb-2 text-sm text-muted">{costs ? tr("فایل‌ها بها و سود را دارند؛ فقط برای خودتان نگه دارید.") : tr("به‌طور پیش‌فرض بها و سود در فایل‌ها نیست.")}</p></Panel>
        )}
      </Section>
      {failed ? <Section><Notice tone="danger">{tr("ساختن فایل انجام نشد؛ دوباره تلاش کنید.")}</Notice></Section> : null}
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
                  <span className="block truncate text-sm text-muted">{file ? <><bdi dir="ltr">{file.name}</bdi><Sep />{tr("{n} ردیف", { n: fmt.id(file.n) })}</> : locked ? tr("برای خروجی، حریم خصوصی را خاموش کنید") : tr("آمادهٔ ساخت فایل")}</span>
                </span>
                {file ? <Button size="sm" variant="secondary" icon="share" onClick={() => void send(d.id)}>{tr("ارسال")}</Button> : <Button size="sm" loading={busy === d.id} disabled={!!locked || busy !== null} onClick={() => void make(d.id)}>{tr("خروجی {label}", { label: d.label })}</Button>}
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
