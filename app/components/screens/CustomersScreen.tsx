"use client";
// S18 Customers: search by name or phone, debt filter, add customer.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { BigFigure, BigMoney, Button, Digits, Empty, Money, Section, StripCard, Tag, TextField, Thumb, Sep } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { customerDebt, dueRows } from "@/lib/data/orders";
import { useActions, useData } from "@/lib/data/store";
import { normText, phoneKey } from "@/lib/data/search";
import { toLatinDigits } from "@/lib/format";
import { useQ, useSession } from "@/lib/session";

type Filter = "all" | "debt" | "overdue";

export function CustomersScreen() {
  const { tr, fmt } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const [filter, setFilter] = useState<Filter>(q.get("filter") === "debt" ? "debt" : q.get("filter") === "overdue" ? "overdue" : "all");
  const [text, setText] = useState(q.get("find") ?? "");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");
  const [add, setAdd] = useState(q.get("sheet") === "add");

  const rows = useMemo(() => {
    const overdue = new Set(dueRows(data.orders).filter((r) => r.days < 0 && r.customerId).map((r) => r.customerId));
    return data.customers.map((c) => ({ c, debt: customerDebt(data.orders, c.id), late: overdue.has(c.id), orders: data.orders.filter((o) => o.customerId === c.id).length }));
  }, [data.customers, data.orders]);
  const debtors = rows.filter((r) => r.debt > 0);
  const totalDebt = debtors.reduce((s, r) => s + r.debt, 0);

  const list = useMemo(() => {
    if (state === "empty") return [];
    const n = normText(text);
    const pk = phoneKey(text);
    return rows.filter((r) => (filter === "all" || (filter === "debt" ? r.debt > 0 : r.late)) && (!n || normText(r.c.name).includes(n) || (pk.length >= 3 && phoneKey(r.c.phone ?? "").includes(pk))));
  }, [rows, filter, text, state]);

  const filterGroups: FilterGroup[] = [
    { id: "debt", label: tr("وضعیت بدهی"), value: filter === "all" ? null : filter, onChange: (v) => setFilter((v as Filter | null) ?? "all"),
      options: [{ value: "debt", label: tr("دارای بدهی ({n})", { n: fmt.id(debtors.length) }) }, { value: "overdue", label: tr("معوق") }] },
  ];
  const active = filter === "all" ? [] : [filter === "debt" ? tr("دارای بدهی") : tr("معوق")];

  return (
    <Screen header={<ListHeader title={tr("مشتریان")} backHref="/more" add={{ label: tr("جدید"), name: tr("مشتری جدید"), onClick: () => setAdd(true) }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام یا تلفن مشتری") }} filter={{ count: active.length, onOpen: () => setSheet(true) }} />}>
      <Section>
        <StripCard strip={totalDebt > 0 ? "orange" : undefined} pad="px-4 py-4">
          <BigFigure caption={tr("جمع بدهی مشتریان")}><BigMoney v={totalDebt} /></BigFigure>
          <p className="mt-1 text-center text-sm text-muted">{tr("{n} مشتری بدهکار از {all} مشتری", { n: fmt.id(debtors.length), all: fmt.id(rows.length) })}</p>
        </StripCard>
      </Section>
      <ActiveFilters labels={active} onClear={() => setFilter("all")} />
      <div className="h-3" />
      {list.length === 0 ? (
        state === "empty" || rows.length === 0 ? (
          <Empty icon="user" text={tr("هنوز مشتری‌ای ثبت نشده")} action={<Button icon="plus" onClick={() => setAdd(true)}>{tr("مشتری جدید")}</Button>} />
        ) : (
          <Empty icon="search" text={tr("مشتری‌ای پیدا نشد")} action={<><Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); setFilter("all"); }}>{tr("پاک کردن فیلترها")}</Button><Button icon="plus" onClick={() => setAdd(true)}>{tr("مشتری جدید")}</Button></>} />
        )
      ) : (
        <ul className="mx-4 divide-y divide-line overflow-hidden card">
          {list.map(({ c, debt, late, orders }) => (
            <li key={c.id}>
              <Link href={`/customers/${c.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                <Thumb name={c.name} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.name}</span>
                  <span className="block truncate text-sm text-muted">{c.phone ? <Digits v={c.phone} /> : tr("بدون تلفن")}<Sep />{c.city ?? tr("بدون شهر")}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  {debt > 0 ? <span className="font-semibold"><Money v={debt} /></span> : <span className="text-sm text-muted">{orders > 0 ? tr("{n} سفارش", { n: fmt.id(orders) }) : tr("بدون سفارش")}</span>}
                  {late ? <Tag tone="danger" icon="alert">{tr("معوق")}</Tag> : debt > 0 ? <Tag tone="warn">{tr("بدهکار")}</Tag> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} groups={filterGroups} resultCount={list.length} activeCount={active.length} onClear={() => setFilter("all")} />
      <NewCustomerSheet open={add} onClose={() => setAdd(false)} />
    </Screen>
  );
}

function NewCustomerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tr, toast } = useSession();
  return (
    <Sheet open={open} onClose={onClose} title={tr("مشتری جدید")}>
      {open ? <NewCustomerForm onClose={onClose} toast={toast} /> : null}
    </Sheet>
  );
}

function NewCustomerForm({ onClose, toast }: { onClose: () => void; toast: (m: string) => void }) {
  const { tr } = useSession();
  const data = useData();
  const actions = useActions();
  const [f, setF] = useState({ name: "", phone: "", city: "" });
  const [tried, setTried] = useState(false);
  const phone = toLatinDigits(f.phone).replace(/\s/g, "");
  const dup = phone.length >= 10 ? data.customers.find((c) => c.phone && phoneKey(c.phone) === phoneKey(phone)) : undefined;
  const nameErr = tried && !f.name.trim() ? tr("نام مشتری را وارد کنید") : "";
  const phoneErr = tried && phone && !/^09\d{9}$/.test(phone) ? tr("شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود") : "";
  function save() {
    setTried(true);
    if (!f.name.trim() || (phone && !/^09\d{9}$/.test(phone))) return;
    const c = actions.addCustomer(f.name.trim(), phone || undefined);
    if (f.city.trim()) actions.updateCustomer(c.id, { city: f.city.trim() });
    toast(tr("مشتری اضافه شد"));
    onClose();
  }
  return (
    <div className="space-y-3 pt-2">
      <TextField label={tr("نام مشتری")} value={f.name} onChange={(v) => setF({ ...f, name: v })} error={nameErr} />
      <TextField label={tr("تلفن همراه (اختیاری)")} value={f.phone} onChange={(v) => setF({ ...f, phone: v })} type="tel" inputMode="tel" dir="ltr" error={phoneErr} hint={tr("برای ارسال یادآوری واتساپ لازم است.")} />
      {dup ? <p className="rounded-lg bg-warn-soft p-3 text-sm font-medium text-warn"><Icon name="alert" size={16} className="me-1 inline" />{tr("این شماره برای «{name}» ثبت شده است.", { name: dup.name })} <Link href={`/customers/${dup.id}`} className="font-semibold underline">{tr("باز کردن مشتری")}</Link></p> : null}
      <TextField label={tr("شهر (اختیاری)")} value={f.city} onChange={(v) => setF({ ...f, city: v })} />
      <div className="flex gap-2 pt-1">
        <Button full size="lg" onClick={save}>{tr("افزودن مشتری")}</Button>
        <Button variant="secondary" size="lg" onClick={onClose}>{tr("انصراف")}</Button>
      </div>
    </div>
  );
}
