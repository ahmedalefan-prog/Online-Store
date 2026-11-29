"use client";
// S22 Supplier detail: contact and purchase history. Amounts are hidden while privacy is on.
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { SupplierSheet } from "@/components/SupplierSheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { BigFigure, BigMoney, Button, Digits, Empty, Money, Panel, Section, Sep, StripCard, Tag } from "@/components/ui";
import { useData } from "@/lib/data/store";
import { useQ, useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Purchase } from "@/lib/types";

export const purchaseTotal = (p: Purchase) => p.lines.reduce((s, l) => s + l.qty * l.unitCost, 0) + p.extra;

export function SupplierScreen({ id }: { id: string }) {
  const { tr, t, fmt } = useSession();
  const q = useQ();
  const data = useData();
  const s = data.suppliers.find((x) => x.id === id);
  const [edit, setEdit] = useState(q.get("sheet") === "edit");
  if (!s) return <Screen header={<DetailHeader title={tr("تأمین‌کننده")} backHref="/suppliers" />}><Empty icon="truck" text={tr("این تأمین‌کننده پیدا نشد")} action={<Button href="/suppliers">{tr("بازگشت به تأمین‌کنندگان")}</Button>} /></Screen>;
  const list = (q.get("state") === "empty" ? [] : data.purchases.filter((p) => p.supplierId === id)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const total = list.reduce((sum, p) => sum + purchaseTotal(p), 0);
  const pieces = list.reduce((sum, p) => sum + p.lines.reduce((a, l) => a + l.qty, 0), 0);
  return (
    <Screen header={<DetailHeader title={s.name} backHref="/suppliers" extra={<Button size="sm" variant="ghost" icon="edit" onClick={() => setEdit(true)}>{tr("ویرایش")}</Button>} />}
      bar={<Button full size="lg" icon="truck" href={`/purchases/new?supplier=${s.id}`}>{tr("دریافت کالا از {name}", { name: s.name })}</Button>} barHeight="6.5rem">
      <Section>
        <Panel className="space-y-1.5 p-4">
          <p className="flex items-center gap-2">
            <Icon name="phone" size={18} className="text-muted" />
            <Digits v={s.phone} className="font-semibold" />
            <a href={`tel:${s.phone}`} aria-label={tr("تماس با {name}", { name: s.name })} className="ms-auto inline-flex min-h-11 items-center gap-1 px-2 font-semibold text-blue-text underline">{tr("تماس")}</a>
          </p>
          {s.focus ? <p className="flex items-center gap-2 text-sm text-muted"><Icon name="box" size={18} />{s.focus}</p> : null}
          {s.city ? <p className="flex items-center gap-2 text-sm text-muted"><Icon name="info" size={18} />{s.city}</p> : null}
          {s.notes ? <p className="flex items-center gap-2 text-sm text-muted"><Icon name="file" size={18} />{s.notes}</p> : null}
        </Panel>
      </Section>
      <Section>
        <StripCard pad="px-4 py-4">
          <BigFigure caption={tr("جمع خریدها")}><BigMoney v={total} sensitive /></BigFigure>
          <p className="mt-1 text-center text-sm text-muted">{tr("{n} خرید، {pieces} عدد کالا", { n: fmt.id(list.length), pieces: fmt.id(pieces) })}</p>
        </StripCard>
      </Section>
      <Section title={tr("سابقهٔ خریدها")}>
        {list.length === 0 ? (
          <Panel><Empty icon="truck" text={tr("هنوز خریدی از این تأمین‌کننده ثبت نشده")} /></Panel>
        ) : (
          <ul className="divide-y divide-line overflow-hidden card">
            {list.map((p) => (
              <li key={p.id}>
                <Link href={`/purchases/${p.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2 hover:bg-soft active:bg-line">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{fmt.date(p.date)}<Sep />{fmt.weekday(p.date)}</span>
                    <span className="block text-sm text-muted">{tr("{n} ردیف، {pieces} عدد", { n: fmt.id(p.lines.length), pieces: fmt.id(p.lines.reduce((a, l) => a + l.qty, 0)) })}<Sep />{t(`m.${p.method}` as Key)}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-semibold"><Money v={purchaseTotal(p)} sensitive /></span>
                    <Tag icon="lock">{tr("با رمز")}</Tag>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <SupplierSheet open={edit} onClose={() => setEdit(false)} supplier={s} />
    </Screen>
  );
}
