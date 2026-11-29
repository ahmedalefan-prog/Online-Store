"use client";
import { useState } from "react";
import { useActions, useData } from "@/lib/data/store";
import { toLatinDigits } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Supplier } from "@/lib/types";
import { Sheet } from "./Sheet";
import { Button, TextField } from "./ui";

/** Add or edit a supplier (S21 / S22 / S23). Saves to the in-memory store. */
export function SupplierSheet({ open, onClose, supplier, onSaved }: { open: boolean; onClose: () => void; supplier?: Supplier | null; onSaved?: (s: Supplier) => void }) {
  const { tr, toast } = useSession();
  const { suppliers } = useData();
  const actions = useActions();
  return (
    <Sheet open={open} onClose={onClose} title={supplier ? tr("ویرایش تأمین‌کننده") : tr("تأمین‌کنندهٔ جدید")}>
      {open ? (
        <Form key={supplier?.id ?? "new"} supplier={supplier ?? null} onClose={onClose} nextId={`s-${String(suppliers.length + 1).padStart(3, "0")}`}
          onSave={(s) => { actions.saveSupplier(s); toast(supplier ? tr("تغییرات ذخیره شد") : tr("تأمین‌کننده اضافه شد")); onSaved?.(s); onClose(); }} />
      ) : null}
    </Sheet>
  );
}

function Form({ supplier, nextId, onSave, onClose }: { supplier: Supplier | null; nextId: string; onSave: (s: Supplier) => void; onClose: () => void }) {
  const { tr } = useSession();
  const [f, setF] = useState({ name: supplier?.name ?? "", phone: supplier?.phone ?? "", focus: supplier?.focus ?? "", city: supplier?.city ?? "", notes: supplier?.notes ?? "" });
  const [tried, setTried] = useState(false);
  const phone = toLatinDigits(f.phone).replace(/\s/g, "");
  const nameErr = tried && !f.name.trim() ? tr("نام تأمین‌کننده را وارد کنید") : "";
  const phoneErr = tried && phone && !/^(0\d{10}|0\d{2}-?\d{8})$/.test(phone) ? tr("شمارهٔ تلفن درست نیست") : "";
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  function save() {
    setTried(true);
    if (!f.name.trim() || (phone && !/^(0\d{10}|0\d{2}-?\d{8})$/.test(phone))) return;
    onSave({ id: supplier?.id ?? nextId, name: f.name.trim(), phone, focus: f.focus.trim(), city: f.city.trim() || undefined, notes: f.notes.trim() || undefined });
  }
  return (
    <div className="space-y-3 pt-2">
      <TextField label={tr("نام تأمین‌کننده")} value={f.name} onChange={set("name")} error={nameErr} />
      <TextField label={tr("تلفن")} value={f.phone} onChange={set("phone")} type="tel" inputMode="tel" dir="ltr" error={phoneErr} />
      <TextField label={tr("چه کالایی می‌دهد؟")} value={f.focus} onChange={set("focus")} placeholder={tr("مثلاً: مانتو و شلوار")} />
      <TextField label={tr("شهر")} value={f.city} onChange={set("city")} />
      <TextField label={tr("یادداشت")} value={f.notes} onChange={set("notes")} />
      <div className="flex gap-2 pt-1">
        <Button full size="lg" onClick={save}>{supplier ? tr("ذخیرهٔ تغییرات") : tr("افزودن تأمین‌کننده")}</Button>
        <Button variant="secondary" size="lg" onClick={onClose}>{tr("انصراف")}</Button>
      </div>
    </div>
  );
}
