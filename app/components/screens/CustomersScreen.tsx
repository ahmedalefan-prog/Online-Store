"use client";
// S18 Customers: search by name or phone, debt filter, add customer.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { ActiveFilters, FilterSheet, ListHeader, type FilterGroup } from "@/components/ListBar";
import { Screen } from "@/components/Shell";
import { BigFigure, BigMoney, Button, Digits, Empty, Money, Section, StripCard, Tag, TextField, Thumb, Sep } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ErrorBox, Skeleton } from "@/components/States";
import { useErrorText, isDomainError } from "@/components/errors";
import { usePaged, useQuery, useRepo, useRun } from "@/lib/data/provider";
import { tehranDate } from "@/lib/domain/dates";
import { toLatinDigits } from "@/lib/format";
import { useQ, useSession } from "@/lib/session";

type Filter = "all" | "debt" | "overdue";

export function CustomersScreen() {
  const { tr, fmt } = useSession();
  const q = useQ();
  const [filter, setFilter] = useState<Filter>(q.get("filter") === "debt" ? "debt" : q.get("filter") === "overdue" ? "overdue" : "all");
  const [text, setText] = useState(q.get("find") ?? "");
  const [searchOpen, setSearchOpen] = useState(q.get("search") === "open");
  const [sheet, setSheet] = useState(q.get("sheet") === "filter");
  const [add, setAdd] = useState(q.get("sheet") === "add");

  const needle = text.trim();
  const paged = usePaged((r, after: { name: string; id: string } | null, limit) => r.parties.listCustomers({ q: needle || undefined, debtOnly: filter === "debt", after: after ?? undefined, limit }), 40, [needle, filter], (c) => ({ name: c.name, id: c.id }));
  const meta = useQuery(async (r) => {
    // Only the debtors are read (not the whole table): their count and sum come from this one bounded query.
    const [total, debtors, due] = await Promise.all([r.parties.customerCount(), r.parties.listCustomers({ debtOnly: true, limit: 1000 }), r.orders.dueInstallments({ until: tehranDate(new Date()) })]);
    const late = new Set(due.filter((d) => d.days < 0 && d.customerId).map((d) => d.customerId as string));
    return { total, debtors: debtors.length, totalDebt: debtors.reduce((s, c) => s + Math.max(0, c.debt), 0), late };
  });
  const late = meta.data?.late ?? new Set<string>();
  const items = paged.items.filter((c) => filter !== "overdue" || late.has(c.id));
  const totalDebt = meta.data?.totalDebt ?? 0;
  const debtorsN = meta.data?.debtors ?? 0;
  const rowsN = meta.data?.total ?? 0;

  const filterGroups: FilterGroup[] = [
    { id: "debt", label: tr("وضعیت بدهی"), value: filter === "all" ? null : filter, onChange: (v) => setFilter((v as Filter | null) ?? "all"),
      options: [{ value: "debt", label: tr("دارای بدهی ({n})", { n: fmt.id(debtorsN) }) }, { value: "overdue", label: tr("معوق") }] },
  ];
  const active = filter === "all" ? [] : [filter === "debt" ? tr("دارای بدهی") : tr("معوق")];

  return (
    <Screen header={<ListHeader title={tr("مشتریان")} backHref="/more" add={{ label: tr("جدید"), name: tr("مشتری جدید"), onClick: () => setAdd(true) }} search={{ open: searchOpen, setOpen: setSearchOpen, text, setText, placeholder: tr("نام یا تلفن مشتری") }} filter={{ count: active.length, onOpen: () => setSheet(true) }} />}>
      <Section>
        <StripCard strip={totalDebt > 0 ? "orange" : undefined} pad="px-4 py-4">
          <BigFigure caption={tr("جمع بدهی مشتریان")}><BigMoney v={totalDebt} /></BigFigure>
          <p className="mt-1 text-center text-sm text-muted">{tr("{n} مشتری بدهکار از {all} مشتری", { n: fmt.id(debtorsN), all: fmt.id(rowsN) })}</p>
        </StripCard>
      </Section>
      <ActiveFilters labels={active} onClear={() => setFilter("all")} />
      <div className="h-3" />
      {paged.error ? <ErrorBox error={paged.error} onRetry={paged.reload} /> : paged.loading && paged.items.length === 0 ? <div className="px-4"><Skeleton rows={5} /></div> : items.length === 0 ? (
        rowsN === 0 && !needle ? (
          <Empty icon="user" text={tr("هنوز مشتری‌ای ثبت نشده")} action={<Button icon="plus" onClick={() => setAdd(true)}>{tr("مشتری جدید")}</Button>} />
        ) : (
          <Empty icon="search" text={tr("مشتری‌ای پیدا نشد")} action={<><Button variant="secondary" onClick={() => { setText(""); setSearchOpen(false); setFilter("all"); }}>{tr("پاک کردن فیلترها")}</Button><Button icon="plus" onClick={() => setAdd(true)}>{tr("مشتری جدید")}</Button></>} />
        )
      ) : (
        <ul className="mx-4 divide-y divide-line overflow-hidden card">
          {items.map((c) => { const debt = c.debt; const isLate = late.has(c.id); return (
            <li key={c.id}>
              <Link href={`/customers/view/?id=${c.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                <Thumb name={c.name} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.name}</span>
                  <span className="block truncate text-sm text-muted">{c.phone ? <Digits v={c.phone} /> : tr("بدون تلفن")}<Sep />{c.city ?? tr("بدون شهر")}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  {debt > 0 ? <span className="font-semibold"><Money v={debt} /></span> : <span className="text-sm text-muted">{tr("بدون بدهی")}</span>}
                  {isLate ? <Tag tone="danger" icon="alert">{tr("معوق")}</Tag> : debt > 0 ? <Tag tone="warn">{tr("بدهکار")}</Tag> : null}
                </span>
              </Link>
            </li>
          ); })}
        </ul>
      )}
      {paged.hasMore ? <div className="p-4"><Button full variant="secondary" loading={paged.loadingMore} onClick={paged.loadMore}>{tr("نمایش بیشتر")}</Button></div> : null}
      <FilterSheet open={sheet} onClose={() => setSheet(false)} groups={filterGroups} resultCount={items.length} activeCount={active.length} onClear={() => setFilter("all")} />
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
  const run = useRun();
  const repo = useRepo();
  const errorText = useErrorText();
  const router = useRouter();
  const [f, setF] = useState({ name: "", phone: "", city: "" });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [existing, setExisting] = useState<{ id: string; name: string } | null>(null);
  const phone = toLatinDigits(f.phone).replace(/\s/g, "");
  const nameErr = tried && !f.name.trim() ? tr("نام مشتری را وارد کنید") : "";
  const phoneErr = tried && phone && !/^09\d{9}$/.test(phone) ? tr("شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود") : "";
  async function save() {
    setTried(true);
    if (!f.name.trim() || (phone && !/^09\d{9}$/.test(phone))) return;
    setBusy(true);
    setServerError("");
    setExisting(null);
    const r = await run(async (x) => {
      const c = await x.parties.addCustomer(f.name.trim(), phone || undefined);
      if (f.city.trim()) await x.parties.updateCustomer(c.id, { city: f.city.trim() });
      return c;
    });
    setBusy(false);
    if (!r.ok) {
      if (isDomainError(r.error, "phone_taken")) {
        const id = String((r.error as { details?: { existingId?: string } }).details?.existingId ?? "");
        const other = id ? await repo.parties.getCustomer(id).catch(() => null) : null;
        if (other) setExisting({ id, name: other.name });
      }
      setServerError(errorText(r.error));
      return;
    }
    toast(tr("مشتری اضافه شد"));
    onClose();
  }
  return (
    <div className="space-y-3 pt-2">
      <TextField label={tr("نام مشتری")} value={f.name} onChange={(v) => setF({ ...f, name: v })} error={nameErr} />
      <TextField label={tr("تلفن همراه (اختیاری)")} value={f.phone} onChange={(v) => setF({ ...f, phone: v })} type="tel" inputMode="tel" dir="ltr" error={phoneErr} hint={tr("برای ارسال یادآوری واتساپ لازم است.")} />
      {serverError ? <p className="rounded-lg bg-warn-soft p-3 text-sm font-fig text-warn" role="alert"><Icon name="alert" size={16} className="me-1 inline" />{serverError}{existing ? <> <button type="button" className="font-semibold underline" onClick={() => router.push(`/customers/view/?id=${existing.id}`)}>{tr("باز کردن مشتری")}</button></> : null}</p> : null}
      <TextField label={tr("شهر (اختیاری)")} value={f.city} onChange={(v) => setF({ ...f, city: v })} />
      <div className="flex gap-2 pt-1">
        <Button full size="lg" loading={busy} onClick={() => void save()}>{tr("افزودن مشتری")}</Button>
        <Button variant="secondary" size="lg" onClick={onClose}>{tr("انصراف")}</Button>
      </div>
    </div>
  );
}
