"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { PinSheet } from "@/components/PinSheet";
import { VariantPicker } from "@/components/Pickers";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, KV, Money, NumberField, Panel, Section, Stepper, Tag, TextField, Thumb, Sep } from "@/components/ui";
import { findVariant, totalStock } from "@/lib/data/products";
import { useActions, useData, useSuppliers } from "@/lib/data/store";
import { vid } from "@/lib/fixtures/products";
import { lowVariants } from "@/lib/data/products";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method, PurchaseLine } from "@/lib/types";

type Line = { variantId: string; qty: number; cost: number | null };

export function PurchaseScreen() {
  const { tr, privacy } = useSession();
  const [unlocked, setUnlocked] = useState(false);
  const router = useRouter();
  if (privacy && !unlocked) {
    return (
      <Screen header={<WorkHeader title={tr("دریافت کالا / خرید")} closeHref="/more" />}>
        <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-soft text-muted"><Icon name="lock" size={28} /></span>
          <p className="text-base font-bold">{tr("برای ثبت خرید، رمز حریم خصوصی لازم است")}</p>
          <Button variant="secondary" href="/more">{tr("بازگشت")}</Button>
        </div>
        <PinSheet open req={{ reason: tr("برای ثبت خرید، رمز حریم خصوصی لازم است"), action: tr("باز کردن خرید"), onSuccess: () => setUnlocked(true), onCancel: () => (window.history.length > 1 ? router.back() : router.push("/more")) }} onClose={() => {}} />
      </Screen>
    );
  }
  return <Form />;
}

function Form() {
  const { tr, t, fmt, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const suppliers = useSuppliers();
  const [supplierId, setSupplierId] = useState<string | null>(state === "empty-lines" ? null : "s-001");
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
  const [done, setDone] = useState<number | null>(state === "success" ? 20 : null);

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
    actions.receivePurchase(pl, extra ?? 0);
    setDone(qtyTotal);
  }
  function addVariant(vId: string) {
    setLines((ls) => (ls.some((l) => l.variantId === vId) ? ls.map((l) => (l.variantId === vId ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { variantId: vId, qty: 1, cost: null }]));
  }

  return (
    <Screen header={<DetailHeader title={tr("دریافت کالا / خرید")} backHref="/more" />}
      bar={<div className="space-y-2">
        <div className="flex items-center justify-between"><span className="text-sm font-bold text-muted">{tr("جمع کل خرید")}</span><span className="text-xl font-bold"><Money v={total} /></span></div>
        <Button full size="lg" disabled={!!reason} onClick={save}>{tr("ثبت خرید و افزایش موجودی")}</Button>
        {reason ? <p className="text-center text-sm font-medium text-muted" role="status">{reason}</p> : null}
      </div>} barHeight="12rem">
      <Section title={tr("تأمین‌کننده")}>
        <button type="button" onClick={() => setSupOpen(true)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-panel px-4 text-start hover:bg-soft">
          <Icon name="truck" className="text-muted" />
          <span className="flex-1 font-bold">{supplier ? supplier.name : tr("انتخاب تأمین‌کننده")}</span>
          <Icon name="chevron" size={18} className="text-muted" />
        </button>
      </Section>

      <Section title={tr("کالاها")} action={<Button size="sm" icon="plus" onClick={() => setPick(true)}>{tr("افزودن کالا")}</Button>}>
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
                <li key={l.variantId} className="space-y-2 rounded-xl border border-line bg-panel p-3">
                  <div className="flex items-start gap-3">
                    <Thumb name={f.product.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{f.product.name}</p>
                      <p className="text-sm text-muted"><bdi>{fmt.id(f.variant.size)}</bdi><Sep />{f.variant.color}</p>
                    </div>
                    <button type="button" aria-label={tr("حذف {name}", { name: f.product.name })} onClick={() => setLines(lines.filter((_, k) => k !== i))} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-soft"><Icon name="trash" /></button>
                  </div>
                  <div className="flex items-end gap-3">
                    <div className="shrink-0"><p className="mb-1 text-sm font-bold">{tr("تعداد")}</p><Stepper label={tr("تعداد خرید {name}", { name: f.product.name })} value={l.qty} min={1} onChange={(v) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: v } : x)))} /></div>
                    <div className="min-w-0 flex-1"><NumberField label={tr("بهای واحد")} value={l.cost} unit error={err} onChange={(v) => setLines(lines.map((x, k) => (k === i ? { ...x, cost: v } : x)))} /></div>
                  </div>
                  <p className="text-sm text-muted">{tr("میانگین فعلی")} <Money v={f.product.avgCost} />{newCost ? <>  {tr("← جدید")} <Money v={newCost} /></> : null}</p>
                  <div className="flex items-center justify-between"><span className="text-sm text-muted">{tr("جمع ردیف")}</span><span className="font-bold"><Money v={l.qty * (l.cost ?? 0)} /></span></div>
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
          {suppliers.map((s) => <li key={s.id}><button type="button" onClick={() => { setSupplierId(s.id); setSupOpen(false); }} className="flex min-h-14 w-full flex-col items-start justify-center py-2 text-start hover:bg-soft"><span className="font-bold">{s.name}</span><span className="text-sm text-muted">{s.focus}</span></button></li>)}
        </ul>
        <p className="py-2 text-sm text-muted">{tr("افزودن تأمین‌کنندهٔ جدید در نسخهٔ نهایی ساخته می‌شود.")}</p>
      </Sheet>
      <VariantPicker open={pick} onClose={() => setPick(false)} onPick={(_, v) => addVariant(v.id)} />
      <Sheet open={done !== null} onClose={() => setDone(null)} title={tr("خرید ثبت شد؛ موجودی {done} عدد بالا رفت", { done: fmt.id(done ?? 0) })}
        footer={<div className="flex flex-col gap-2"><Button size="lg" icon="printer" href="/labels?from=purchase">{tr("چاپ برچسب {done} عدد", { done: fmt.id(done ?? 0) })}</Button><Button variant="secondary" onClick={() => { setDone(null); toast(tr("خرید ثبت شد")); }} href="/more">{tr("پایان")}</Button></div>}>
        <p className="py-3">{tr("بهای میانگین کالاهای خریداری‌شده به‌روز شد.")}</p>
      </Sheet>
    </Screen>
  );
}
