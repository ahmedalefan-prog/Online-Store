"use client";
// S21 Suppliers: list with last purchase, add supplier.
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { SupplierSheet } from "@/components/SupplierSheet";
import { ListHeader } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Button, Digits, Empty, Sep, Thumb } from "@/components/ui";
import { normText, phoneKey } from "@/lib/data/search";
import { useQuery } from "@/lib/data/provider";
import { useQ, useSession } from "@/lib/session";

export function SuppliersScreen() {
  const { tr, fmt } = useSession();
  const q = useQ();
  const [add, setAdd] = useState(q.get("sheet") === "add");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [text, setText] = useState(q.get("find") ?? "");
  // The suppliers of one shop are few: they are read together with the date of their latest purchase (one small query each).
  const res = useQuery(async (r) => {
    const sups = await r.parties.listSuppliers();
    const last = await Promise.all(sups.map(async (s) => (await r.purchases.listPurchases({ supplierId: s.id, limit: 1 }))[0]?.date ?? null));
    return sups.map((s, i) => ({ ...s, last: last[i] }));
  });
  const n = normText(text);
  const pk = phoneKey(text);
  return (
    <Screen header={<ListHeader title={tr("تأمین‌کنندگان")} backHref="/more" add={{ label: tr("جدید"), name: tr("تأمین‌کنندهٔ جدید"), onClick: () => setAdd(true) }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام یا تلفن تأمین‌کننده") }} />}>
      <QueryView q={res} rows={4}>
        {(all) => {
          const list = all.filter((s) => !n || normText(s.name).includes(n) || normText(s.focus ?? "").includes(n) || (pk.length >= 3 && phoneKey(s.phone).includes(pk)));
          if (list.length === 0 && all.length > 0) return <Empty icon="search" text={tr("تأمین‌کننده‌ای پیدا نشد")} action={<Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); }}>{tr("پاک کردن جستجو")}</Button>} />;
          if (list.length === 0) return <Empty icon="truck" text={tr("هنوز تأمین‌کننده‌ای ثبت نشده")} action={<Button icon="plus" onClick={() => setAdd(true)}>{tr("تأمین‌کنندهٔ جدید")}</Button>} />;
          return (
            <ul className="mx-4 mt-3 divide-y divide-line overflow-hidden card">
              {list.map((s) => (
                <li key={s.id}>
                  <Link href={`/suppliers/view/?id=${s.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                    <Thumb name={s.name} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{s.name}</span>
                      <span className="block truncate text-sm text-muted">{s.focus || tr("بدون توضیح")}{s.phone ? <><Sep /><Digits v={s.phone} /></> : null}</span>
                      <span className="block text-xs text-muted">{s.last ? tr("آخرین خرید: {date}", { date: fmt.dateI(s.last) }) : tr("هنوز خریدی ثبت نشده")}</span>
                    </span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </QueryView>
      <SupplierSheet open={add} onClose={() => setAdd(false)} />
    </Screen>
  );
}
