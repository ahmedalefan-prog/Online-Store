"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PrivacyGate } from "@/components/PrivacyGate";
import { VariantPicker } from "@/components/Pickers";
import { ScanButton } from "@/components/ScanButton";
import { Sheet } from "@/components/Sheet";
import { SupplierSheet } from "@/components/SupplierSheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Chip, KV, Money, NumberField, Panel, Section, Stepper, Tag, TextField, Thumb, Sep } from "@/components/ui";
import { findByBarcode, findVariant, totalStock } from "@/lib/data/products";
import { useActions, useData, useSuppliers } from "@/lib/data/store";
import { vid } from "@/lib/fixtures/products";
import { lowVariants } from "@/lib/data/products";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method, PurchaseLine } from "@/lib/types";

type Line = { variantId: string; qty: number; cost: number | null };

export function PurchaseScreen() {
  const { tr } = useSession();
  return (
    <PrivacyGate title={tr("دریافت کالا / خرید")} closeHref="/more" reason={tr("برای ثبت خرید، رمز حریم خصوصی لازم است")} action={tr("باز کردن خرید")}>
      <Form />
    </PrivacyGate>
  );
}

function Form() {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const suppliers = useSuppliers();
  const [supplierId, setSupplierId] = useState<string | null>(q.get("supplier") ?? (state === "empty-lines" ? null : "s-001"));
  const [lines, setLines] = useState<Line[]>(() => {
    if (q.get("from") === "low") {
      const only = q.get("only");
      return lowVariants(data.products).filter((v) => !only || v.id === only).map((v) => ({ variantId: v.id, qty: 5, cost: null }));
    }
    if (state === "empty-lines") return [];
    const base: Line[] = [{ variantId: vid("p-001", "M", "مشکی"), qty: 10, cost: 1_710_000 }, { variantId: vid("p-001", "L", "مشکی"), qty: 10, cost: 1_710_000 }];
    if (state === "cost-missing") return base.map((l) => ({ ...l, cost: null }));
    if (state === "cost-above-price") return [{ ...base[0], cost: 3_000_000 }, base[1]];
    return base;
  });
  const [extra, setExtra] = useState<number | null>(null);
  const [extraNote, setExtraNote] = useState("");
  const [method, setMethod] = useState<Method>("cash");
  const [tried, setTried] = useState(state === "cost-missing");
  const [pick, setPick] = useState(false);
  const [supOpen, setSupOpen] = useState(false);
  const [newSup, setNewSup] = useState(false);
  const [done, setDone] = useState<number | null>(state === "success" ? 20 : null);
  const [doneId, setDoneId] = useState<string | null>(null);

  const linesTotal = lines.reduce((s, l) => s + l.qty * (l.cost ?? 0), 0);
  const total = linesTotal + (extra ?? 0);
  const qtyTotal = lines.reduce((s, l) => s + l.qty, 0);
  const missing = lines.some((l) => !l.cost);
  const reason = lines.length === 0 ? tr("یک کالا اضافه کنید") : missing ? tr("بهای واحد همهٔ ردیف‌ها را وارد کنید") : !supplierId ? tr("تأمین‌کننده را انتخاب کنید") : "";
  const supplier = suppliers.find((s) => s.id === supplierId);

  function save() {
    setTried(true);
    if (reason) return;
    const pl: PurchaseLine[] = lines.map((l) => ({ variantId: l.variantId, qty: l.qty, unitCost: l.cost ?? 0 }));
    const id = actions.receivePurchase(pl, extra ?? 0, { supplierId: supplierId ?? "", method, extraNote: extraNote.trim() || undefined });
    setDoneId(id);
    setDone(qtyTotal);
  }
  function scanAdd(code: string) {
    const f = findByBarcode(data.products, code);
    if (!f) { toast(tr("بارکد {code} پیدا نشد", { code: fmt.digits(code) }), "warn"); return; }
    addVariant(f.variant.id);
  }
  function addVariant(vId: string) {
    setLines((ls) => (ls.some((l) => l.variantId === vId) ? ls.map((l) => (l.variantId === vId ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { variantId: vId, qty: 1, cost: null }]));
  }

  return (
    <Screen header={<DetailHeader title={tr("دریافت کالا / خرید")} backHref="/more" />}
      bar={<div className="space-y-2">
        <div className="flex items-center justify-between"><span className="text-sm font-semibold text-muted">{tr("جمع کل خرید")}</span><span className="text-base font-semibold"><Money v={total} /></span></div>
        <Button full size="lg" disabled={!!reason} onClick={save}>{tr("ثبت خرید و افزایش موجودی")}</Button>
        {reason ? <p className="text-center text-sm font-normal text-muted" role="status">{reason}</p> : null}
      </div>} barHeight="12rem">
      <Section title={tr("تأمین‌کننده")}>
        <button type="button" onClick={() => setSupOpen(true)} className="flex min-h-14 w-full items-center gap-3 card px-4 text-start hover:bg-soft">
          <Icon name="truck" className="text-muted" />
          <span className="flex-1 font-semibold">{supplier ? supplier.name : tr("انتخاب تأمین‌کننده")}</span>
          <Icon name="chevron" size={18} className="text-muted" />
        </button>
      </Section>

      <Section title={tr("کالاها")} action={<div className="flex items-center gap-2"><ScanButton onCode={scanAdd} /><Button size="sm" icon="plus" onClick={() => setPick(true)}>{tr("افزودن کالا")}</Button></div>}>
        {lines.length === 0 ? <p className="rounded-xl border border-dashed border-line bg-panel py-8 text-center text-muted">{tr("هنوز کالایی اضافه نشده")}</p> : (
          <ul className="space-y-2">
            {lines.map((l, i) => {
              const f = findVariant(data.products, l.variantId);
              if (!f) return null;
              const stock = totalStock(f.product);
              const newCost = l.cost ? Math.round((stock * f.product.avgCost + l.qty * l.cost) / (stock + l.qty)) : null;
              const above = (l.cost ?? 0) > f.product.price;
              const err = tried && !l.cost ? tr("بهای واحد را وارد کنید") : "";
              return (
                <li key={l.variantId} className="space-y-2 card p-3">
                  <div className="flex items-start gap-3">
                    <Thumb name={f.product.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{f.product.name}</p>
                      <p className="text-sm text-muted"><bdi>{fmt.id(f.variant.size)}</bdi><Sep />{f.variant.color}</p>
                    </div>
                    <button type="button" aria-label={tr("حذف {name}", { name: f.product.name })} onClick={() => setLines(lines.filter((_, k) => k !== i))} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button>
                  </div>
                  <div className="flex items-end gap-3">
                    <div className="shrink-0"><p className="mb-1 text-sm font-semibold">{tr("تعداد")}</p><Stepper label={tr("تعداد خرید {name}", { name: f.product.name })} value={l.qty} min={1} onChange={(v) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: v } : x)))} /></div>
                    <div className="min-w-0 flex-1"><NumberField label={tr("بهای واحد")} value={l.cost} unit error={err} onChange={(v) => setLines(lines.map((x, k) => (k === i ? { ...x, cost: v } : x)))} /></div>
                  </div>
                  <p className="text-sm text-muted">{tr("میانگین فعلی")} <Money v={f.product.avgCost} />{newCost ? <>  {tr("← جدید")} <Money v={newCost} /></> : null}</p>
                  <div className="flex items-center justify-between"><span className="text-sm text-muted">{tr("جمع ردیف")}</span><span className="font-semibold"><Money v={l.qty * (l.cost ?? 0)} /></span></div>
                  {above ? <Tag icon="alert" tone="warn">{tr("بها از قیمت فروش (")}<Money v={f.product.price} />{tr(") بیشتر است")}</Tag> : null}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={tr("هزینهٔ جانبی")} className="space-y-2">
        <NumberField label={tr("مبلغ هزینهٔ جانبی (حمل، بیمه، …)")} value={extra} onChange={setExtra} unit />
        <TextField label={tr("توضیح")} value={extraNote} onChange={setExtraNote} />
        <p className="text-sm text-muted">{tr("بین ردیف‌ها به نسبت مبلغ تقسیم می‌شود.")}</p>
      </Section>

      <Section title={tr("روش پرداخت")}>
        <div role="radiogroup" aria-label={tr("روش پرداخت")} className="flex flex-wrap gap-2">
          {(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}
        </div>
        <p className="mt-1 text-sm text-muted">{tr("پرداخت هنگام دریافت انجام می‌شود (نسیهٔ تأمین‌کننده در نسخهٔ اول نیست).")}</p>
      </Section>

      <Section title={tr("خلاصه")}>
        <Panel className="p-4">
          <KV k={tr("جمع ردیف‌ها")} v={<Money v={linesTotal} />} />
          <KV k={tr("هزینهٔ جانبی")} v={<Money v={extra ?? 0} />} />
          <div className="border-t border-line pt-2"><KV strong k={tr("جمع کل")} v={<Money v={total} />} /></div>
        </Panel>
      </Section>

      <Sheet open={supOpen} onClose={() => setSupOpen(false)} title={tr("انتخاب تأمین‌کننده")}>
        <ul className="divide-y divide-line pt-2">
          {suppliers.map((s) => <li key={s.id}><button type="button" onClick={() => { setSupplierId(s.id); setSupOpen(false); }} className="flex min-h-14 w-full flex-col items-start justify-center py-2 text-start hover:bg-soft"><span className="font-semibold">{s.name}</span><span className="text-sm text-muted">{s.focus}</span></button></li>)}
        </ul>
        <div className="py-3"><Button full variant="secondary" icon="plus" onClick={() => { setSupOpen(false); setNewSup(true); }}>{tr("تأمین‌کنندهٔ جدید")}</Button></div>
      </Sheet>
      <SupplierSheet open={newSup} onClose={() => setNewSup(false)} onSaved={(x) => setSupplierId(x.id)} />
      <VariantPicker open={pick} onClose={() => setPick(false)} onPick={(_, v) => addVariant(v.id)} />
      <Sheet open={done !== null} onClose={() => setDone(null)} title={tr("خرید ثبت شد؛ موجودی {done} عدد بالا رفت", { done: fmt.id(done ?? 0) })}
        footer={<div className="flex flex-col gap-2"><Button size="lg" icon="printer" href="/labels?from=purchase">{tr("چاپ برچسب {done} عدد", { done: fmt.id(done ?? 0) })}</Button>{doneId ? <Button variant="secondary" href={`/purchases/${doneId}`}>{tr("مشاهدهٔ خرید")}</Button> : null}<Button variant="ghost" onClick={() => { setDone(null); toast(tr("خرید ثبت شد")); }} href="/more">{tr("پایان")}</Button></div>}>
        <p className="py-3">{tr("بهای میانگین کالاهای خریداری‌شده به‌روز شد.")}</p>
      </Sheet>
    </Screen>
  );
}
