"use client";
// S21 Suppliers: list with last purchase, add supplier.
import Link from "next/link";
import { useState } from "react";
import { normText, phoneKey } from "@/lib/data/search";
import { Icon } from "@/components/Icon";
import { SupplierSheet } from "@/components/SupplierSheet";
import { ListHeader } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { Button, Digits, Empty, Sep, Thumb } from "@/components/ui";
import { useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";

export function SuppliersScreen() {
  const { tr, fmt } = useSession();
  const q = useQ();
  const data = useData();
  const [add, setAdd] = useState(q.get("sheet") === "add");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  const all = q.get("state") === "empty" ? [] : data.suppliers;
  const n = normText(text);
  const pk = phoneKey(text);
  const list = all.filter((s) => !n || normText(s.name).includes(n) || normText(s.focus ?? "").includes(n) || (pk.length >= 3 && phoneKey(s.phone).includes(pk)));
  return (
    <Screen header={<ListHeader title={tr("تأمین‌کنندگان")} backHref="/more" add={{ label: tr("جدید"), name: tr("تأمین‌کنندهٔ جدید"), onClick: () => setAdd(true) }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام یا تلفن تأمین‌کننده") }} />}>
      {list.length === 0 && all.length > 0 ? (
        <Empty icon="search" text={tr("تأمین‌کننده‌ای پیدا نشد")} action={<Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); }}>{tr("پاک کردن جستجو")}</Button>} />
      ) : list.length === 0 ? (
        <Empty icon="truck" text={tr("هنوز تأمین‌کننده‌ای ثبت نشده")} action={<Button icon="plus" onClick={() => setAdd(true)}>{tr("تأمین‌کنندهٔ جدید")}</Button>} />
      ) : (
        <ul className="mx-4 mt-3 divide-y divide-line overflow-hidden card">
          {list.map((s) => {
            const mine = data.purchases.filter((p) => p.supplierId === s.id);
            const last = mine.map((p) => p.date).sort().at(-1);
            return (
              <li key={s.id}>
                <Link href={`/suppliers/${s.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                  <Thumb name={s.name} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.name}</span>
                    <span className="block truncate text-sm text-muted">{s.focus || tr("بدون توضیح")}<Sep /><Digits v={s.phone} /></span>
                    <span className="block text-xs text-muted">{mine.length > 0 ? tr("{n} خرید، آخرین: {date}", { n: fmt.id(mine.length), date: fmt.date(last ?? "") }) : tr("هنوز خریدی ثبت نشده")}</span>
                  </span>
                  <Icon name="chevron" size={18} className="text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <SupplierSheet open={add} onClose={() => setAdd(false)} />
    </Screen>
  );
}
