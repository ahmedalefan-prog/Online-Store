"use client";
import { useState } from "react";
import { useRun } from "@/lib/data/provider";
import type { SupplierRow } from "@/lib/db/repositories/parties";
import { toLatinDigits } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useErrorText } from "./errors";
import { Sheet } from "./Sheet";
import { Button, Notice, TextField } from "./ui";

/** Add or edit a supplier (S21 / S22 / S23). Saved through repo.parties.saveSupplier. */
export function SupplierSheet({ open, onClose, supplier, onSaved }: { open: boolean; onClose: () => void; supplier?: SupplierRow | null; onSaved?: (id: string) => void }) {
  const { tr } = useSession();
  return (
    <Sheet open={open} onClose={onClose} title={supplier ? tr("ویرایش تأمین‌کننده") : tr("تأمین‌کنندهٔ جدید")}>
      {open ? <Form key={supplier?.id ?? "new"} supplier={supplier ?? null} onClose={onClose} onSaved={onSaved} /> : null}
    </Sheet>
  );
}

function Form({ supplier, onClose, onSaved }: { supplier: SupplierRow | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const { tr, toast } = useSession();
  const run = useRun();
  const errorText = useErrorText();
  const [f, setF] = useState({ name: supplier?.name ?? "", phone: supplier?.phone ?? "", focus: supplier?.focus ?? "", city: supplier?.city ?? "", notes: supplier?.notes ?? "" });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const phone = toLatinDigits(f.phone).replace(/\s/g, "");
  const phoneOk = !phone || /^(0\d{10}|0\d{2}-?\d{8})$/.test(phone);
  const nameErr = tried && !f.name.trim() ? tr("نام تأمین‌کننده را وارد کنید") : "";
  const phoneErr = tried && !phoneOk ? tr("شمارهٔ تلفن درست نیست") : "";
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  async function save() {
    setTried(true);
    if (!f.name.trim() || !phoneOk) return;
    setBusy(true);
    setProblem("");
    const r = await run((x) => x.parties.saveSupplier({ id: supplier?.id, name: f.name.trim(), phone, focus: f.focus.trim(), city: f.city.trim(), notes: f.notes.trim() }));
    setBusy(false);
    if (!r.ok) { setProblem(errorText(r.error)); return; }
    toast(supplier ? tr("تغییرات ذخیره شد") : tr("تأمین‌کننده اضافه شد"));
    onSaved?.(r.value);
    onClose();
  }
  return (
    <div className="space-y-3 pt-2">
      <TextField label={tr("نام تأمین‌کننده")} value={f.name} onChange={set("name")} error={nameErr} />
      <TextField label={tr("تلفن")} value={f.phone} onChange={set("phone")} type="tel" inputMode="tel" dir="ltr" error={phoneErr} />
      <TextField label={tr("چه کالایی می‌دهد؟")} value={f.focus} onChange={set("focus")} placeholder={tr("مثلاً: مانتو و شلوار")} />
      <TextField label={tr("شهر")} value={f.city} onChange={set("city")} />
      <TextField label={tr("یادداشت")} value={f.notes} onChange={set("notes")} />
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <div className="flex gap-2 pt-1">
        <Button full size="lg" loading={busy} onClick={() => void save()}>{supplier ? tr("ذخیرهٔ تغییرات") : tr("افزودن تأمین‌کننده")}</Button>
        <Button variant="secondary" size="lg" onClick={onClose}>{tr("انصراف")}</Button>
      </div>
    </div>
  );
}
