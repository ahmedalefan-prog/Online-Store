"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { ScanButton } from "@/components/ScanButton";
import { AdjustSheet } from "@/components/AdjustSheet";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Chip, Digits, Empty, Field, KV, Money, Notice, NumberField, Panel, Section, TextField, Sep } from "@/components/ui";
import { available, isLow, isOut } from "@/lib/data/products";
import { useActions, useCategories, useData } from "@/lib/data/store";
import { ean13 } from "@/lib/fixtures/ean";
import { vid } from "@/lib/fixtures/products";
import { useQ, useSession } from "@/lib/session";
import type { Product, Variant } from "@/lib/types";

export function ProductScreen({ id }: { id: string | null }) {
  const { tr } = useSession();
  const { products } = useData();
  const found = id ? products.find((p) => p.id === id) : undefined;
  if (id && !found) {
    return <Screen header={<DetailHeader title={tr("محصول")} backHref="/products" />}><Empty text={tr("این محصول پیدا نشد")} action={<Button href="/products">{tr("بازگشت به محصولات")}</Button>} /></Screen>;
  }
  return <Editor key={id ?? "new"} source={found ?? null} />;
}

function Editor({ source }: { source: Product | null }) {
  const { tr, fmt, privacy, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const router = useRouter();
  const data = useData();
  const actions = useActions();
  const cats = useCategories();
  const creating = !source;
  const nextId = `p-${String(data.products.length + 1).padStart(3, "0")}`;
  const [draft, setDraft] = useState<Product>(() => source ?? { id: nextId, name: "", categoryId: "", price: 0, avgCost: 0, colors: [], sizes: [], defaultThreshold: 2, variants: [] });
  const [dirty, setDirty] = useState(false);
  const [tried, setTried] = useState(state === "invalid");
  const [sheetVid, setSheetVid] = useState<string | null>(() => (state === "variant-sheet" || state === "dup-barcode" || q.get("sheet") === "adjust" ? source?.variants[0]?.id ?? null : null));
  const [adjust, setAdjust] = useState(q.get("sheet") === "adjust");
  const [addOpen, setAddOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [colorsText, setColorsText] = useState("");
  const [pickedSizes, setPickedSizes] = useState<string[]>([]);
  const [barcode, setBarcode] = useState(q.get("barcode") ?? "");
  const [newColor, setNewColor] = useState("");
  const [newSize, setNewSize] = useState("");

  const cat = cats.find((c) => c.id === draft.categoryId);
  const archived = !!draft.archived || state === "archived";
  const change = (patch: Partial<Product>) => { setDraft((d) => ({ ...d, ...patch })); setDirty(true); };
  const priceError = tried && !(draft.price > 0) ? tr("قیمت فروش را وارد کنید") : "";
  const nameError = tried && !draft.name.trim() ? tr("نام محصول را وارد کنید") : "";
  const catError = tried && creating && !draft.categoryId ? tr("ابتدا دسته را انتخاب کنید") : "";
  const colorList = colorsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
  const gridCount = pickedSizes.length * colorList.length;
  const sheetV = draft.variants.find((v) => v.id === sheetVid) ?? null;

  function generate() {
    const variants: Variant[] = [];
    let k = 0;
    for (const color of colorList) for (const size of pickedSizes) {
      k++;
      variants.push({ id: vid(draft.id, size, color), productId: draft.id, size, color, barcode: k === 1 && barcode ? barcode : ean13(`2000009${draft.id.slice(-2)}${String(k).padStart(3, "0")}`), onHand: 0, reserved: 0, threshold: draft.defaultThreshold });
    }
    setDraft((d) => ({ ...d, colors: colorList, sizes: pickedSizes, variants }));
    setDirty(true);
  }
  function save() {
    setTried(true);
    if (!draft.name.trim() || !(draft.price > 0) || !draft.categoryId) return;
    if (creating && draft.variants.length === 0) { toast(tr("ابتدا تنوع‌ها را بسازید"), "warn"); return; }
    actions.saveProduct(draft);
    toast(tr("محصول ذخیره شد"));
    setDirty(false);
    if (creating) router.push(`/products/${draft.id}`);
  }
  function patchVariant(vId: string, patch: Partial<Variant>) {
    setDraft((d) => ({ ...d, variants: d.variants.map((v) => (v.id === vId ? { ...v, ...patch } : v)) }));
    setDirty(true);
  }
  function addColorSize() {
    const colors = newColor.trim() && !draft.colors.includes(newColor.trim()) ? [...draft.colors, newColor.trim()] : draft.colors;
    const sizes = newSize && !draft.sizes.includes(newSize) ? [...draft.sizes, newSize] : draft.sizes;
    const have = new Set(draft.variants.map((v) => v.id));
    const add: Variant[] = [];
    for (const c of colors) for (const s of sizes) {
      const id = vid(draft.id, s, c);
      if (!have.has(id)) add.push({ id, productId: draft.id, size: s, color: c, barcode: ean13(`2000009${draft.id.slice(-2)}${String(draft.variants.length + add.length + 1).padStart(3, "0")}`), onHand: 0, reserved: 0, threshold: draft.defaultThreshold });
    }
    const order = cat?.sizes ?? sizes;
    setDraft((d) => ({ ...d, colors, sizes: [...sizes].sort((a, b) => order.indexOf(a) - order.indexOf(b)), variants: [...d.variants, ...add] }));
    setDirty(true); setAddOpen(false); setNewColor(""); setNewSize("");
  }

  const dup = sheetV ? data.products.flatMap((p) => p.variants.map((v) => ({ p, v }))).find((x) => x.v.barcode === sheetV.barcode && x.v.id !== sheetV.id) : undefined;
  const dupDemo = state === "dup-barcode" && sheetV && !dup ? data.products.find((p) => p.id === "p-003") : undefined;
  const barcodeError = dup ? tr("این بارکد برای «{name}، {size} {color}» ثبت شده است", { name: dup.p.name, size: fmt.id(dup.v.size), color: dup.v.color }) : dupDemo ? tr("این بارکد برای «شلوار جین مام‌استایل، ۴۰ آبی روشن» ثبت شده است") : "";

  const showSave = creating || dirty;
  const bar = archived ? undefined : showSave ? (
    <Button full size="lg" onClick={save}>{tr("ذخیرهٔ محصول")}</Button>
  ) : (
    <Button full size="lg" icon="printer" href={`/labels?product=${draft.id}`}>{tr("چاپ برچسب")}</Button>
  );

  return (
    <Screen header={<DetailHeader title={creating ? tr("محصول جدید") : draft.name} backHref="/products" extra={!creating && !archived ? <Button size="sm" variant="ghost" icon="plus" onClick={() => setAddOpen(true)}>{tr("رنگ / سایز")}</Button> : null} />} bar={bar} barHeight="6.5rem">
      {archived ? (
        <div className="px-4 pt-3"><Notice icon="archive" action={<Button size="sm" onClick={() => { actions.archiveProduct(draft.id, false); setDraft({ ...draft, archived: false }); toast(tr("محصول بازگردانی شد")); }}>{tr("بازگردانی")}</Button>}>{tr("این محصول بایگانی شده و فقط‌خواندنی است. چیزی حذف نشده.")}</Notice></div>
      ) : null}

      {creating && q.get("barcode") ? <div className="px-4 pt-3"><Notice icon="barcode">{tr("بارکد اسکن‌شده")} <Digits v={q.get("barcode") ?? ""} className="font-semibold" /> {tr("برای اولین تنوع این محصول ثبت می‌شود.")}</Notice></div> : null}

      <Section title={tr("عکس‌ها")}>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <span className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-soft text-3xl font-semibold text-muted" aria-label={tr("عکس اصلی")}><span aria-hidden="true">{draft.name.charAt(0) || tr("؟")}</span><span className="text-xs font-normal">{tr("اصلی")}</span></span>
          {draft.colors.map((c) => <span key={c} className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-soft text-sm text-muted"><Icon name="image" /><span>{c}</span></span>)}
          {!archived ? <button type="button" onClick={() => toast(tr("افزودن عکس در نسخهٔ نهایی ساخته می‌شود"))} className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-muted text-sm font-semibold text-blue-text hover:bg-soft"><Icon name="plus" />{tr("افزودن عکس")}</button> : null}
        </div>
      </Section>

      <Section className="space-y-3">
        <TextField label={tr("نام محصول")} value={draft.name} onChange={(v) => change({ name: v })} error={nameError} disabled={archived} />
        <Field label={tr("دسته")} error={catError}>
          {(p) => (
            <select {...p} value={draft.categoryId} disabled={archived || !creating} onChange={(e) => { const c = cats.find((x) => x.id === e.target.value); change({ categoryId: e.target.value, sizes: c?.sizes ?? [] }); setPickedSizes(c?.sizes ?? []); }}>
              <option value="">{tr("انتخاب دسته…")}</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </Field>
        {cat ? <p className="text-sm text-muted">{tr("سیستم سایز:")} {cat.system === "letters" ? tr("حروفی") : cat.system === "numbers" ? tr("عددی") : tr("فری‌سایز")}<Sep />{cat.sizes.map((s) => fmt.id(s)).join(tr("، "))}</p> : null}
        <NumberField label={tr("قیمت فروش")} value={draft.price || null} onChange={(v) => change({ price: v ?? 0 })} unit error={priceError} disabled={archived} />
        {!privacy && !creating ? (
          <Panel className="p-3"><KV k={tr("میانگین بهای تمام‌شده")} v={<Money v={draft.avgCost} />} /><KV k={tr("حاشیهٔ سود")} v={<span><bdi>{fmt.id(Math.round(((draft.price - draft.avgCost) / draft.price) * 100))}{tr("٪")}</bdi></span>} /></Panel>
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

      {draft.variants.length > 0 ? (
        <Section title={tr("موجودی (سایز × رنگ)")}>
          <div className="overflow-x-auto card p-2">
            <table className="w-full border-separate border-spacing-1 text-center text-sm">
              <thead><tr><th scope="col"><span className="sr-only">{tr("سایز / رنگ")}</span></th>{draft.colors.map((c) => <th key={c} scope="col" className="px-1 text-xs font-semibold text-muted">{c}</th>)}</tr></thead>
              <tbody>
                {draft.sizes.map((s) => (
                  <tr key={s}>
                    <th scope="row" className="pe-1 text-xs font-semibold text-muted"><bdi>{fmt.id(s)}</bdi></th>
                    {draft.colors.map((c) => {
                      const v = draft.variants.find((x) => x.size === s && x.color === c);
                      if (!v) return <td key={c}><span className="block min-h-11 rounded-lg bg-surface" aria-hidden="true" /></td>;
                      const low = isLow(v);
                      const out = isOut(v);
                      return (
                        <td key={c}>
                          <button type="button" onClick={() => setSheetVid(v.id)} aria-label={tr("{s} {c}: موجود {onHand}{reserved}{low}{out}", { s, c, onHand: v.onHand, reserved: v.reserved ? tr("، رزرو {n}", { n: v.reserved }) : "", low: low ? tr("، کم") : "", out: out ? tr("، ناموجود") : "" })}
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
            <NumberField label={tr("آستانهٔ پیش‌فرض کمبود موجودی")} value={draft.defaultThreshold} onChange={(v) => change({ defaultThreshold: v ?? 0 })} disabled={archived} />
            <TextField label={tr("یادداشت")} value={draft.notes ?? ""} onChange={(v) => change({ notes: v })} disabled={archived} />
          </Section>
          <Section className="space-y-2">
            <Link href={`/labels?product=${draft.id}`} className="flex min-h-12 items-center gap-3 rounded-lg border border-line bg-panel px-4 font-semibold hover:bg-soft"><Icon name="printer" className="text-muted" />{tr("چاپ برچسب")}</Link>
            <Link href={`/products/${draft.id}/history`} className="flex min-h-12 items-center gap-3 rounded-lg border border-line bg-panel px-4 font-semibold hover:bg-soft"><Icon name="file" className="text-muted" />{tr("تاریخچهٔ موجودی")}</Link>
            {!archived ? <Button full variant="secondary" icon="archive" onClick={() => setArchiveOpen(true)}>{tr("بایگانی محصول")}</Button> : null}
          </Section>
        </>
      ) : null}

      <Sheet open={!!sheetV} onClose={() => setSheetVid(null)} title={sheetV ? tr("{size}، {color}", { size: fmt.id(sheetV.size), color: sheetV.color }) : ""}>
        {sheetV ? (
          <div className="space-y-3 pt-2">
            <Field label={tr("بارکد")} error={barcodeError}>{(p) => <div className="flex items-center gap-2"><input {...p} dir="ltr" inputMode="numeric" value={dupDemo && !dup ? ean13("200000003005") : sheetV.barcode} disabled={archived} onChange={(e) => patchVariant(sheetV.id, { barcode: e.target.value.replace(/\D/g, "") })} className={`${p.className} text-start`} />{!archived ? <ScanButton onCode={(c) => patchVariant(sheetV.id, { barcode: c.replace(/\D/g, "") })} /> : null}</div>}</Field>
            <NumberField label={tr("قیمت اختصاصی (اختیاری)")} value={sheetV.priceOverride ?? null} onChange={(v) => patchVariant(sheetV.id, { priceOverride: v ?? undefined })} unit placeholder={fmt.num(draft.price)} disabled={archived} />
            <NumberField label={tr("آستانهٔ کمبود")} value={sheetV.threshold} onChange={(v) => patchVariant(sheetV.id, { threshold: v ?? 0 })} disabled={archived} />
            <Panel className="p-3">
              <KV k={tr("موجودی در قفسه")} v={<bdi>{fmt.id(sheetV.onHand)}</bdi>} />
              <KV k={tr("رزرو")} v={<bdi>{fmt.id(sheetV.reserved)}</bdi>} />
              <KV k={tr("قابل فروش")} v={<bdi>{fmt.id(available(sheetV))}</bdi>} strong />
            </Panel>
            <Button full variant="secondary" icon="edit" onClick={() => setAdjust(true)}>{tr("ثبت شمارش موجودی")}</Button>
            <Link href={`/products/${draft.id}/history`} className="flex min-h-11 items-center gap-1 font-semibold text-blue-text underline">{tr("تاریخچهٔ حرکت")}</Link>
            <p className="text-sm text-muted">{tr("بارکد:")} <Digits v={sheetV.barcode} />  {tr("(ارقام لاتین روی برچسب)")}</p>
          </div>
        ) : null}
      </Sheet>
      {!creating && sheetV ? <AdjustSheet open={adjust} onClose={() => setAdjust(false)} product={draft} variantId={sheetV.id} onAdjusted={(id, d) => setDraft((x) => ({ ...x, variants: x.variants.map((v) => (v.id === id ? { ...v, onHand: v.onHand + d } : v)) }))} /> : null}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={tr("افزودن رنگ / سایز")} footer={<Button full size="lg" disabled={!newColor.trim() && !newSize} onClick={addColorSize}>{tr("افزودن تنوع‌ها")}</Button>}>
        <div className="space-y-3 pt-2">
          <TextField label={tr("رنگ جدید")} value={newColor} onChange={setNewColor} />
          <Field label={tr("سایز جدید")}>{(p) => <select {...p} value={newSize} onChange={(e) => setNewSize(e.target.value)}><option value="">{tr("بدون تغییر")}</option>{(cat?.sizes ?? []).filter((s) => !draft.sizes.includes(s)).map((s) => <option key={s} value={s}>{fmt.id(s)}</option>)}</select>}</Field>
        </div>
      </Sheet>
      <Sheet open={archiveOpen} onClose={() => setArchiveOpen(false)} title={tr("بایگانی «{name}»؟", { name: draft.name })} footer={<div className="flex gap-2"><Button full size="lg" onClick={() => { actions.archiveProduct(draft.id, true); setDraft({ ...draft, archived: true }); setArchiveOpen(false); toast(tr("محصول بایگانی شد؛ چیزی حذف نشد")); }}>{tr("بایگانی {name}", { name: draft.name })}</Button><Button variant="secondary" size="lg" onClick={() => setArchiveOpen(false)}>{tr("انصراف")}</Button></div>}>
        <p className="py-3">{tr("محصول از فهرست و فروش کنار می‌رود، اما سابقهٔ سفارش‌ها و موجودی حذف نمی‌شود. هر زمان می‌توانید بازگردانی کنید.")}</p>
      </Sheet>
    </Screen>
  );
}
