"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { ScanButton } from "@/components/ScanButton";
import { AdjustSheet } from "@/components/AdjustSheet";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Button, Chip, Digits, Empty, Field, KV, Money, Notice, NumberField, Panel, Section, TextField, Sep } from "@/components/ui";
import { isDomainError, useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { ProductRow, VariantRow } from "@/lib/db/repositories/catalog";
import { getPhotoStore, savePhoto } from "@/lib/native/photos";
import { useQ, useSession } from "@/lib/session";

export function ProductScreen({ id }: { id: string | null }) {
  const { tr } = useSession();
  const q = useQuery(async (r) => ({ product: id ? await r.catalog.getProduct(id) : null, cats: await r.catalog.listCategories(), photos: id ? await r.catalog.listPhotos(id) : [] }), [id]);
  return (
    <QueryView q={q} rows={4}>
      {({ product, cats, photos }) => id && !product ? (
        <Screen header={<DetailHeader title={tr("محصول")} backHref="/products" />}><Empty text={tr("این محصول پیدا نشد")} action={<Button href="/products">{tr("بازگشت به محصولات")}</Button>} /></Screen>
      ) : <Editor key={id ?? "new"} source={product} cats={cats} photos={photos} />}
    </QueryView>
  );
}

type Cat = { id: string; name: string; system: "letters" | "numbers" | "free"; sizes: string[] };
type VEdit = { barcode?: string; priceOverride?: number | null; threshold?: number | null };
type NewV = { size: string; color: string; barcode?: string };
const vkey = (size: string, color: string) => `${size}\u0000${color}`;

/** Photos of one product: thumbnails from the photo store, a button to add (camera/gallery through the file picker, ADR-005 compression). */
function Photos({ product, photos, archived, name, colors }: { product: ProductRow | null; photos: { id: string; colour: string | null; absent: boolean }[]; archived: boolean; name: string; colors: string[] }) {
  const { tr, toast } = useSession();
  const run = useRun();
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const key = photos.map((p) => p.id).join(",");
  useEffect(() => {
    let alive = true;
    getPhotoStore().then(async (st) => {
      const out: Record<string, string | null> = {};
      for (const p of photos) out[p.id] = p.absent ? null : await st.url(p.id, true);
      if (alive) setUrls(out);
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  async function add(file: File) {
    if (!product) return;
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const info = await savePhoto(id, file); // the file first, then the row (ADR-005 write order)
      const r = await run((x) => x.catalog.addPhoto({ id, productId: product.id, width: info.width, height: info.height, bytes: info.bytes }));
      if (r.ok) toast(tr("عکس اضافه شد"));
    } catch {
      toast(tr("این عکس خوانده نشد؛ عکس دیگری انتخاب کنید"), "warn");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      {photos.map((p) => (
        urls[p.id]
          // eslint-disable-next-line @next/next/no-img-element
          ? <img key={p.id} src={urls[p.id] ?? ""} alt={tr("عکس {name}", { name })} className="size-24 shrink-0 rounded-xl border border-line object-cover" />
          : <span key={p.id} className="flex size-24 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-muted bg-soft text-xs text-muted"><Icon name="image" />{p.absent ? tr("عکس در این گوشی نیست") : ""}</span>
      ))}
      {photos.length === 0 ? <span className="flex size-24 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-soft text-3xl font-semibold text-muted" aria-label={tr("عکس اصلی")}><span aria-hidden="true">{name.charAt(0) || tr("؟")}</span><span className="text-xs font-normal">{tr("بدون عکس")}</span></span> : null}
      {colors.length === 0 ? null : null}
      {!archived && product ? (
        <>
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add(f); }} />
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-muted text-sm font-semibold text-blue-text hover:bg-soft disabled:text-muted"><Icon name="plus" />{busy ? tr("در حال ذخیره…") : tr("افزودن عکس")}</button>
        </>
      ) : null}
    </div>
  );
}

function Editor({ source, cats, photos }: { source: ProductRow | null; cats: Cat[]; photos: { id: string; colour: string | null; absent: boolean }[] }) {
  const { tr, fmt, privacy, toast } = useSession();
  const q = useQ();
  const router = useRouter();
  const run = useRun();
  const errorText = useErrorText();
  const creating = !source;
  const [name, setName] = useState(source?.name ?? "");
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? "");
  const [price, setPrice] = useState<number>(source?.price ?? 0);
  const [notes, setNotes] = useState(source?.notes ?? "");
  const [threshold, setThreshold] = useState<number | null>(source?.productThreshold ?? null);
  const [edits, setEdits] = useState<Record<string, VEdit>>({});
  const [added, setAdded] = useState<NewV[]>([]);
  const [dirty, setDirty] = useState(false);
  const [tried, setTried] = useState(false);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [adjust, setAdjust] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [colorsText, setColorsText] = useState("");
  const [pickedSizes, setPickedSizes] = useState<string[]>([]);
  const [barcode, setBarcode] = useState(q.get("barcode") ?? "");
  const [newColor, setNewColor] = useState("");
  const [newSize, setNewSize] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [barcodeError, setBarcodeError] = useState("");

  const cat = cats.find((c) => c.id === categoryId);
  const archived = !!source?.archived;
  const touch = () => setDirty(true);
  const priceError = tried && !(price > 0) ? tr("قیمت فروش را وارد کنید") : "";
  const nameError = tried && !name.trim() ? tr("نام محصول را وارد کنید") : "";
  const catError = tried && creating && !categoryId ? tr("ابتدا دسته را انتخاب کنید") : "";
  const colorList = colorsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
  const gridCount = pickedSizes.length * colorList.length;

  // One list of variants for the grid: the saved ones (live stock from the database) plus the ones added in this editor.
  type V = { key: string; id?: string; size: string; color: string; barcode: string; priceOverride: number | null; threshold: number; onHand: number; reserved: number; available: number; saved: VariantRow | null };
  const saved: V[] = (source?.variants ?? []).filter((v) => !v.archived).map((v) => {
    const e = edits[v.id] ?? {};
    return { key: vkey(v.size, v.color), id: v.id, size: v.size, color: v.color, barcode: e.barcode ?? v.barcode, priceOverride: e.priceOverride !== undefined ? e.priceOverride : v.priceOverride, threshold: e.threshold ?? v.threshold, onHand: v.onHand, reserved: v.reserved, available: v.available, saved: v };
  });
  const fresh: V[] = added.filter((a) => !saved.some((s) => s.key === vkey(a.size, a.color))).map((a) => ({ key: vkey(a.size, a.color), size: a.size, color: a.color, barcode: a.barcode ?? "", priceOverride: null, threshold: threshold ?? 2, onHand: 0, reserved: 0, available: 0, saved: null }));
  const variants = [...saved, ...fresh];
  const sizes = [...new Set(variants.map((v) => v.size))].sort((a, b) => (cat?.sizes ?? []).indexOf(a) - (cat?.sizes ?? []).indexOf(b));
  const colors = [...new Set(variants.map((v) => v.color))];
  const sheetV = variants.find((v) => v.key === sheetKey) ?? null;
  const patchVariant = (v: V, patch: VEdit) => {
    setBarcodeError("");
    if (v.id) setEdits((e) => ({ ...e, [v.id!]: { ...e[v.id!], ...patch } }));
    else setAdded((a) => a.map((x) => (vkey(x.size, x.color) === v.key ? { ...x, ...(patch.barcode !== undefined ? { barcode: patch.barcode } : {}) } : x)));
    touch();
  };

  function generate() {
    const list: NewV[] = [];
    let k = 0;
    for (const color of colorList) for (const size of pickedSizes) { k++; list.push({ size, color, barcode: k === 1 && barcode ? barcode : undefined }); }
    setAdded(list);
    touch();
  }
  function addColorSize() {
    const cs = newColor.trim() ? [...colors, newColor.trim()] : colors;
    const ss = newSize ? [...sizes, newSize] : sizes;
    const list: NewV[] = [];
    for (const c of new Set(cs)) for (const sz of new Set(ss)) if (!variants.some((v) => v.key === vkey(sz, c))) list.push({ size: sz, color: c });
    setAdded((a) => [...a, ...list]);
    touch(); setAddOpen(false); setNewColor(""); setNewSize("");
  }
  async function save() {
    setTried(true);
    setSaveError("");
    if (!name.trim() || !(price > 0) || !categoryId) return;
    if (variants.length === 0) { toast(tr("ابتدا تنوع‌ها را بسازید"), "warn"); return; }
    setSaving(true);
    const r = await run((x) => x.catalog.saveProduct({
      id: source?.id, name, categoryId, price, notes, defaultThreshold: threshold,
      variants: variants.map((v) => ({ id: v.id, size: v.size, color: v.color, barcode: v.barcode || undefined, priceOverride: v.priceOverride, threshold: v.id ? v.threshold : undefined })),
    }));
    setSaving(false);
    if (r.ok) {
      toast(tr("محصول ذخیره شد"));
      setDirty(false);
      setAdded([]);
      setEdits({});
      if (creating) router.replace(`/products/view/?id=${r.value}`);
    } else if (isDomainError(r.error, "barcode_taken") || isDomainError(r.error, "bad_barcode")) {
      setBarcodeError(errorText(r.error));
      const bc = String(r.error.details.barcode ?? "");
      const hit = variants.find((v) => v.barcode === bc);
      if (hit) setSheetKey(hit.key);
      setSaveError(errorText(r.error));
    } else setSaveError(errorText(r.error));
  }
  async function archive(on: boolean) {
    if (!source) return;
    const r = await run((x) => x.catalog.archiveProduct(source.id, on));
    if (r.ok) { setArchiveOpen(false); toast(on ? tr("محصول بایگانی شد؛ چیزی حذف نشد") : tr("محصول بازگردانی شد")); }
  }

  const showSave = creating || dirty;
  const bar = archived ? undefined : showSave ? (
    <Button full size="lg" loading={saving} onClick={() => void save()}>{tr("ذخیرهٔ محصول")}</Button>
  ) : (
    <Button full size="lg" icon="printer" href={`/labels?product=${source?.id ?? ""}`}>{tr("چاپ برچسب")}</Button>
  );
  const avgCost = source?.avgCost ?? 0;

  return (
    <Screen header={<DetailHeader title={creating ? tr("محصول جدید") : name} backHref="/products" extra={!creating && !archived ? <Button size="sm" variant="ghost" icon="plus" onClick={() => setAddOpen(true)}>{tr("رنگ / سایز")}</Button> : null} />} bar={bar} barHeight="6.5rem">
      {archived ? (
        <div className="px-4 pt-3"><Notice icon="archive" action={<Button size="sm" onClick={() => void archive(false)}>{tr("بازگردانی")}</Button>}>{tr("این محصول بایگانی شده و فقط‌خواندنی است. چیزی حذف نشده.")}</Notice></div>
      ) : null}

      {saveError ? <div className="px-4 pt-3"><Notice tone="danger">{saveError}</Notice></div> : null}

      {creating && q.get("barcode") ? <div className="px-4 pt-3"><Notice icon="barcode">{tr("بارکد اسکن‌شده")} <Digits v={q.get("barcode") ?? ""} className="font-semibold" /> {tr("برای اولین تنوع این محصول ثبت می‌شود.")}</Notice></div> : null}

      <Section title={tr("عکس‌ها")}>
        <Photos product={source} photos={photos} archived={archived} name={name} colors={colors} />
      </Section>

      <Section className="space-y-3">
        <TextField label={tr("نام محصول")} value={name} onChange={(v) => { setName(v); touch(); }} error={nameError} disabled={archived} />
        <Field label={tr("دسته")} error={catError}>
          {(p) => (
            <select {...p} value={categoryId} disabled={archived || !creating} onChange={(e) => { const c = cats.find((x) => x.id === e.target.value); setCategoryId(e.target.value); touch(); setPickedSizes(c?.sizes ?? []); setAdded([]); }}>
              <option value="">{tr("انتخاب دسته…")}</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </Field>
        {cat ? <p className="text-sm text-muted">{tr("سیستم سایز:")} {cat.system === "letters" ? tr("حروفی") : cat.system === "numbers" ? tr("عددی") : tr("فری‌سایز")}<Sep />{cat.sizes.map((s) => fmt.id(s)).join(tr("، "))}</p> : null}
        <NumberField label={tr("قیمت فروش")} value={price || null} onChange={(v) => { setPrice(v ?? 0); touch(); }} unit error={priceError} disabled={archived} />
        {!privacy && !creating ? (
          <Panel className="p-3"><KV k={tr("میانگین بهای تمام‌شده")} v={<Money v={avgCost} />} />{price > 0 ? <KV k={tr("حاشیهٔ سود")} v={<span><bdi>{fmt.id(Math.round(((price - avgCost) / price) * 100))}{tr("٪")}</bdi></span>} /> : null}</Panel>
        ) : null}
      </Section>

      {creating ? (
        <Section title={tr("تنوع‌ها (سایز × رنگ)")} className="space-y-3">
          {cat ? (
            <>
              <div role="group" aria-label={tr("سایزها")} className="flex flex-wrap gap-2">
                {cat.sizes.map((s) => <Chip key={s} selected={pickedSizes.includes(s)} onClick={() => setPickedSizes(pickedSizes.includes(s) ? pickedSizes.filter((x) => x !== s) : [...pickedSizes, s])}>{fmt.id(s)}</Chip>)}
              </div>
              <TextField label={tr("رنگ‌ها (با ویرگول جدا کنید)")} value={colorsText} onChange={setColorsText} placeholder={tr("مثلاً: مشکی، کرمی")} />
              <Button variant="secondary" disabled={gridCount === 0} onClick={generate}>{gridCount ? tr("ساخت {gridCount} تنوع", { gridCount: fmt.id(gridCount) }) : tr("سایز و رنگ را وارد کنید")}</Button>
            </>
          ) : <p className="text-sm text-muted">{tr("ابتدا دسته را انتخاب کنید تا سایزها نمایش داده شوند.")}</p>}
          <TextField label={tr("بارکد اولین تنوع (اختیاری)")} value={barcode} onChange={(v) => setBarcode(v.replace(/\D/g, ""))} dir="ltr" inputMode="numeric" hint={tr("اگر خالی بماند، بارکد خودکار ساخته می‌شود.")} />
        </Section>
      ) : null}

      {variants.length > 0 ? (
        <Section title={tr("موجودی (سایز × رنگ)")}>
          <div className="overflow-x-auto card p-2">
            <table className="w-full border-separate border-spacing-1 text-center text-sm">
              <thead><tr><th scope="col"><span className="sr-only">{tr("سایز / رنگ")}</span></th>{colors.map((c) => <th key={c} scope="col" className="px-1 text-xs font-semibold text-muted">{c}</th>)}</tr></thead>
              <tbody>
                {sizes.map((s) => (
                  <tr key={s}>
                    <th scope="row" className="pe-1 text-xs font-semibold text-muted"><bdi>{fmt.id(s)}</bdi></th>
                    {colors.map((c) => {
                      const v = variants.find((x) => x.size === s && x.color === c);
                      if (!v) return <td key={c}><span className="block min-h-11 rounded-lg bg-surface" aria-hidden="true" /></td>;
                      const low = v.onHand > 0 && v.available <= v.threshold;
                      const out = v.onHand <= 0;
                      return (
                        <td key={c}>
                          <button type="button" onClick={() => setSheetKey(v.key)} aria-label={tr("{s} {c}: موجود {onHand}{reserved}{low}{out}", { s, c, onHand: v.onHand, reserved: v.reserved ? tr("، رزرو {n}", { n: v.reserved }) : "", low: low ? tr("، کم") : "", out: out ? tr("، ناموجود") : "" })}
                            className={`flex min-h-12 w-full min-w-14 flex-col items-center justify-center rounded-lg border px-1 ${out ? "border-dashed border-muted bg-surface text-muted" : low ? "border-warn bg-warn-soft text-warn" : "border-line bg-panel"} hover:bg-soft active:bg-line`}>
                            <span className="text-base font-semibold leading-none"><bdi>{fmt.id(v.onHand)}</bdi></span>
                            {v.reserved > 0 ? <span className="text-xs leading-tight text-muted">{tr("رزرو")} <bdi>{fmt.id(v.reserved)}</bdi></span> : null}
                            {low ? <span className="text-xs font-semibold leading-tight">{tr("کم")}</span> : null}
                            {out ? <span className="text-xs leading-tight">{tr("ناموجود")}</span> : null}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-muted">{tr("عدد بزرگ: موجودی در قفسه. عدد کوچک: رزرو برای سفارش‌های جدید.")}</p>
        </Section>
      ) : null}

      {!creating ? (
        <>
          <Section title={tr("تنظیمات")} className="space-y-3">
            <NumberField label={tr("آستانهٔ پیش‌فرض کمبود موجودی")} value={threshold} onChange={(v) => { setThreshold(v); touch(); }} disabled={archived} />
            <TextField label={tr("یادداشت")} value={notes} onChange={(v) => { setNotes(v); touch(); }} disabled={archived} />
          </Section>
          <Section className="space-y-2">
            <Link href={`/labels?product=${source?.id}`} className="flex min-h-12 items-center gap-3 rounded-lg border border-line bg-panel px-4 font-semibold hover:bg-soft"><Icon name="printer" className="text-muted" />{tr("چاپ برچسب")}</Link>
            <Link href={`/products/history/?id=${source?.id}`} className="flex min-h-12 items-center gap-3 rounded-lg border border-line bg-panel px-4 font-semibold hover:bg-soft"><Icon name="file" className="text-muted" />{tr("تاریخچهٔ موجودی")}</Link>
            {!archived ? <Button full variant="secondary" icon="archive" onClick={() => setArchiveOpen(true)}>{tr("بایگانی محصول")}</Button> : null}
          </Section>
        </>
      ) : null}

      <Sheet open={!!sheetV} onClose={() => { setSheetKey(null); setBarcodeError(""); }} title={sheetV ? tr("{size}، {color}", { size: fmt.id(sheetV.size), color: sheetV.color }) : ""}>
        {sheetV ? (
          <div className="space-y-3 pt-2">
            <Field label={tr("بارکد")} error={barcodeError || undefined}>{(p) => <div className="flex items-center gap-2"><input {...p} dir="ltr" inputMode="numeric" value={sheetV.barcode} placeholder={sheetV.id ? undefined : tr("خودکار")} disabled={archived} onChange={(e) => patchVariant(sheetV, { barcode: e.target.value.replace(/[^0-9A-Za-z-]/g, "") })} className={`${p.className} text-start`} />{!archived ? <ScanButton onCode={(c) => patchVariant(sheetV, { barcode: c.replace(/[^0-9A-Za-z-]/g, "") })} /> : null}</div>}</Field>
            <NumberField label={tr("قیمت اختصاصی (اختیاری)")} value={sheetV.priceOverride} onChange={(v) => patchVariant(sheetV, { priceOverride: v })} unit placeholder={fmt.num(price)} disabled={archived || !sheetV.id} />
            <NumberField label={tr("آستانهٔ کمبود")} value={sheetV.threshold} onChange={(v) => patchVariant(sheetV, { threshold: v ?? 0 })} disabled={archived || !sheetV.id} />
            <Panel className="p-3">
              <KV k={tr("موجودی در قفسه")} v={<bdi>{fmt.id(sheetV.onHand)}</bdi>} />
              <KV k={tr("رزرو")} v={<bdi>{fmt.id(sheetV.reserved)}</bdi>} />
              <KV k={tr("قابل فروش")} v={<bdi>{fmt.id(sheetV.available)}</bdi>} strong />
            </Panel>
            {sheetV.id ? <Button full variant="secondary" icon="edit" onClick={() => setAdjust(true)}>{tr("ثبت شمارش موجودی")}</Button> : null}
            <Link href={`/products/history/?id=${source?.id}`} className="flex min-h-11 items-center gap-1 font-semibold text-blue-text underline">{tr("تاریخچهٔ حرکت")}</Link>
            {sheetV.barcode ? <p className="text-sm text-muted">{tr("بارکد:")} <Digits v={sheetV.barcode} />  {tr("(ارقام لاتین روی برچسب)")}</p> : null}
          </div>
        ) : null}
      </Sheet>
      {source && sheetV?.id ? <AdjustSheet open={adjust} onClose={() => setAdjust(false)} product={source} variantId={sheetV.id} /> : null}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={tr("افزودن رنگ / سایز")} footer={<Button full size="lg" disabled={!newColor.trim() && !newSize} onClick={addColorSize}>{tr("افزودن تنوع‌ها")}</Button>}>
        <div className="space-y-3 pt-2">
          <TextField label={tr("رنگ جدید")} value={newColor} onChange={setNewColor} />
          <Field label={tr("سایز جدید")}>{(p) => <select {...p} value={newSize} onChange={(e) => setNewSize(e.target.value)}><option value="">{tr("بدون تغییر")}</option>{(cat?.sizes ?? []).filter((s) => !sizes.includes(s)).map((s) => <option key={s} value={s}>{fmt.id(s)}</option>)}</select>}</Field>
        </div>
      </Sheet>
      <Sheet open={archiveOpen} onClose={() => setArchiveOpen(false)} title={tr("بایگانی «{name}»؟", { name })} footer={<div className="flex gap-2"><Button full size="lg" onClick={() => void archive(true)}>{tr("بایگانی {name}", { name })}</Button><Button variant="secondary" size="lg" onClick={() => setArchiveOpen(false)}>{tr("انصراف")}</Button></div>}>
        <p className="py-3">{tr("محصول از فهرست و فروش کنار می‌رود، اما سابقهٔ سفارش‌ها و موجودی حذف نمی‌شود. هر زمان می‌توانید بازگردانی کنید.")}</p>
      </Sheet>
    </Screen>
  );
}
