"use client";
// S17 Categories and size systems: letters, numbers or free size, with custom sizes.
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { ListHeader } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { Button, Chip, Empty, Notice, Section, Segmented, Tag, TextField, Sep } from "@/components/ui";
import { QueryView } from "@/components/States";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { CategoryRow } from "@/lib/db/repositories/catalog";
import { useQ, useSession } from "@/lib/session";

type Category = CategoryRow;

type System = Category["system"];
const PRESETS: Record<"letters" | "numbers", string[]> = {
  letters: ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"],
  numbers: ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "48", "50"],
};
// i18n:keep (stored data value)
const DEFAULTS: Record<System, string[]> = { letters: ["S", "M", "L", "XL"], numbers: ["36", "38", "40", "42"], free: ["فری‌سایز"] };

export function CategoriesScreen() {
  const { tr, fmt } = useSession();
  const q = useQ();
  const cq = useQuery((r) => r.catalog.listCategories());
  const [editing, setEditing] = useState<Category | "new" | null>(q.get("sheet") === "add" ? "new" : null);
  const systemLabel = (s: System) => (s === "letters" ? tr("حروفی") : s === "numbers" ? tr("عددی") : tr("فری‌سایز"));
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  const all = cq.data ?? [];
  const list = all.filter((c) => !text.trim() || c.name.includes(text.trim()));
  return (
    <Screen header={<ListHeader title={tr("دسته‌ها و سایزها")} backHref="/more" add={{ label: tr("جدید"), name: tr("دستهٔ جدید"), onClick: () => setEditing("new") }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام دسته") }} />}>
      <QueryView q={cq} rows={4}>{() => (<>
      {list.length === 0 && all.length > 0 ? (
        <Empty icon="search" text={tr("دسته‌ای پیدا نشد")} action={<Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); }}>{tr("پاک کردن جستجو")}</Button>} />
      ) : list.length === 0 ? (
        <Empty icon="tag" text={tr("هنوز دسته‌ای ندارید")} action={<Button icon="plus" onClick={() => setEditing("new")}>{tr("دستهٔ جدید")}</Button>} />
      ) : (
        <Section>
          <p className="mb-2 text-sm text-muted">{tr("هر دسته سیستم سایز خودش را دارد. برای ویرایش، روی دسته بزنید.")}</p>
          <ul className="divide-y divide-line overflow-hidden card">
            {list.map((c) => {
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setEditing(c)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-start hover:bg-soft active:bg-line">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="truncate font-semibold">{c.name}</span><Tag>{systemLabel(c.system)}</Tag></span>
                      <span className="block truncate text-sm text-muted">{c.sizes.map((s) => fmt.id(s)).join(tr("، "))}</span>
                    </span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      </>)}</QueryView>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? tr("دستهٔ جدید") : tr("ویرایش دسته")}>
        {editing !== null ? <Editor key={editing === "new" ? "new" : editing.id} source={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

function Editor({ source, onClose }: { source: Category | null; onClose: () => void }) {
  const { tr, fmt, toast } = useSession();
  const run = useRun();
  const errorText = useErrorText();
  const cq = useQuery(async (r) => ({ cats: await r.catalog.listCategories(), products: source ? (await r.catalog.listProducts({ categoryId: source.id, limit: 500 })).length : 0 }), [source?.id]);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [name, setName] = useState(source?.name ?? "");
  const [system, setSystem] = useState<System>(source?.system ?? "letters");
  const [sizes, setSizes] = useState<string[]>(source?.sizes ?? DEFAULTS.letters);
  const [custom, setCustom] = useState("");
  const [tried, setTried] = useState(false);
  const products = cq.data?.products ?? 0;
  const preset = system === "free" ? [] : PRESETS[system];
  const customSizes = sizes.filter((s) => !preset.includes(s) && system !== "free");
  const dupName = (cq.data?.cats ?? []).some((c) => c.id !== source?.id && c.name.trim() === name.trim());
  const nameErr = tried && !name.trim() ? tr("نام دسته را وارد کنید") : dupName ? tr("دسته‌ای با این نام وجود دارد") : "";
  const problem = !name.trim() ? tr("نام دسته را وارد کنید") : dupName ? tr("نام دسته تکراری است") : sizes.length === 0 ? tr("حداقل یک سایز لازم است") : "";

  const order = (list: string[]) => [...preset.filter((s) => list.includes(s)), ...list.filter((s) => !preset.includes(s))];
  const toggle = (s: string) => setSizes((cur) => order(cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  function changeSystem(next: System) { setSystem(next); setSizes(DEFAULTS[next]); setCustom(""); }
  function addCustom() {
    const v = custom.trim();
    if (!v || sizes.includes(v)) return;
    setSizes((cur) => order([...cur, v]));
    setCustom("");
  }
  async function save() {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setServerError("");
    const r = await run((x) => x.catalog.saveCategory({ id: source?.id, name: name.trim(), system, sizes }));
    setBusy(false);
    if (!r.ok) { setServerError(errorText(r.error)); return; }
    toast(source ? tr("تغییرات دسته ذخیره شد") : tr("دسته اضافه شد"));
    onClose();
  }

  return (
    <div className="space-y-4 pt-2">
      <TextField label={tr("نام دسته")} value={name} onChange={setName} error={nameErr} placeholder={tr("مثلاً: پالتو")} />
      <div className="space-y-1">
        <p className="text-sm font-semibold">{tr("سیستم سایز")}</p>
        <Segmented label={tr("سیستم سایز")} value={system} onChange={changeSystem} options={[{ value: "letters", label: tr("حروفی") }, { value: "numbers", label: tr("عددی") }, { value: "free", label: tr("فری‌سایز") }]} />
      </div>
      {system === "free" ? (
        <Notice>{tr("این دسته فقط یک سایز دارد: فری‌سایز. محصولات فقط بر اساس رنگ تنوع پیدا می‌کنند.")}</Notice>
      ) : (
        <>
          <div role="group" aria-label={tr("سایزهای آماده")} className="space-y-1">
            <p className="text-sm font-semibold">{tr("سایزهای این دسته")}</p>
            <div className="flex flex-wrap gap-2">{preset.map((s) => <Chip key={s} selected={sizes.includes(s)} onClick={() => toggle(s)}>{fmt.id(s)}</Chip>)}</div>
          </div>
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1"><TextField label={tr("سایز دلخواه")} value={custom} onChange={setCustom} dir="ltr" placeholder={system === "letters" ? "4XL" : "52"} /></div>
              <Button variant="secondary" icon="plus" disabled={!custom.trim() || sizes.includes(custom.trim())} onClick={addCustom}>{tr("افزودن سایز")}</Button>
            </div>
            {customSizes.length > 0 ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label={tr("سایزهای دلخواه")}>
                {customSizes.map((s) => <Chip key={s} icon="x" onClick={() => toggle(s)}>{tr("حذف {s}", { s: fmt.id(s) })}</Chip>)}
              </div>
            ) : null}
          </div>
        </>
      )}
      <p className="rounded-lg bg-soft p-3 text-sm"><span className="font-semibold">{tr("ترتیب نمایش:")}</span>{" "}{sizes.length ? sizes.map((s, i) => <span key={s}>{i > 0 ? <Sep /> : null}<bdi>{fmt.id(s)}</bdi></span>) : tr("هنوز سایزی انتخاب نشده")}</p>
      {source ? <Notice icon="info">{tr("{n} محصول در این دسته هست. تغییر سایزها فقط برای محصولات جدید اعمال می‌شود؛ محصولات فعلی و موجودی‌شان دست نمی‌خورد.", { n: fmt.id(products) })}</Notice> : null}
      <div className="sticky bottom-0 -mx-4 space-y-1 border-t border-line bg-[var(--glass-solid)] px-4 pt-3 pb-1">
        <Button full size="lg" loading={busy} disabled={!!problem} onClick={() => void save()}>{source ? tr("ذخیرهٔ دستهٔ {name}", { name: name.trim() || source.name }) : tr("افزودن دسته")}</Button>
        {problem && tried ? <p className="text-center text-sm text-muted" role="status">{problem}</p> : null}
        {serverError ? <p className="text-center text-sm text-danger" role="status">{serverError}</p> : null}
      </div>
    </div>
  );
}
