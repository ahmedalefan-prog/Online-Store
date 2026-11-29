"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { Button, Notice } from "@/components/ui";
import { SHOP } from "@/lib/fixtures/shop";
import { TODAY } from "@/lib/jalali";
import { useSession } from "@/lib/session";

export const backupFileName = (date: string) => `boutique-yas-${date.replace(/\//g, "-")}.backup`;

// i18n:tr (rendered through tr(x.name))
const TARGETS: { name: string; icon: string }[] = [
  { name: "واتساپ", icon: "chat" },
  { name: "تلگرام", icon: "share" },
  { name: "گوگل درایو", icon: "file" },
  { name: "ایمیل", icon: "chat" },
  { name: "ذخیره در فایل‌های گوشی", icon: "download" },
  { name: "کپی", icon: "copy" },
];

/** Mock of the phone's own share sheet showing the backup file. The owner picks any app; nothing is uploaded by this app. */
export function ShareBackupSheet({ open, onClose, onShared }: { open: boolean; onClose: () => void; onShared: (target: string) => void }) {
  const { fmt, tr } = useSession();
  return (
    <Sheet open={open} onClose={onClose} title={tr("ارسال فایل پشتیبان")}>
      <div className="space-y-3 pt-2">
        <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3">
          <Icon name="archive" size={28} className="text-ink" />
          <div className="min-w-0">
            <p className="truncate font-semibold" dir="ltr">{backupFileName(TODAY)}</p>
            <p className="text-sm text-muted">{fmt.id(SHOP.backupSizeMb)} {tr("مگابایت")}</p>
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-1">
          {TARGETS.map((x) => (
            <li key={x.name}>
              <button type="button" onClick={() => onShared(tr(x.name))} className="flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-lg px-1 text-center text-sm font-semibold hover:bg-soft active:bg-line">
                <Icon name={x.icon} size={26} className="text-ink" />
                <span>{tr(x.name)}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted">{tr("فایل پشتیبان رمزگذاری نشده است؛ آن را فقط برای خودتان یا جایی امن بفرستید.")}</p>
      </div>
    </Sheet>
  );
}

const FILES = [
  { date: "1405/09/03", mb: 178 },
  { date: "1405/08/26", mb: 171 },
  { date: "1405/08/19", mb: 166 },
];

/** Mock of the phone's file picker for restoring. Restoring replaces today's data, so it asks first. */
export function RestoreSheet({ open, onClose, onRestored }: { open: boolean; onClose: () => void; onRestored: (file: string) => void }) {
  const { fmt, tr } = useSession();
  const [picked, setPicked] = useState<string | null>(null);
  const close = () => { setPicked(null); onClose(); };
  return (
    <Sheet open={open} onClose={close} title={picked ? tr("بازیابی از این فایل؟") : tr("انتخاب فایل پشتیبان")}
      footer={picked ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setPicked(null)}>{tr("انصراف")}</Button>
          <Button variant="danger" onClick={() => { const f = picked; setPicked(null); onRestored(f); }}>{tr("جایگزینی و بازیابی")}</Button>
        </div>
      ) : undefined}>
      {picked ? (
        <div className="space-y-3 pt-2">
          <p className="font-semibold" dir="ltr">{picked}</p>
          <Notice tone="warn">{tr("اطلاعات فعلی برنامه با اطلاعات این فایل جایگزین می‌شود. این کار برگشت ندارد.")}</Notice>
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          <p className="text-sm text-muted">{tr("پوشهٔ دانلودها در گوشی")}</p>
          <ul className="space-y-1">
            {FILES.map((f) => {
              const name = backupFileName(f.date);
              return (
                <li key={name}>
                  <button type="button" onClick={() => setPicked(name)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-start hover:bg-soft active:bg-line">
                    <Icon name="archive" className="text-ink" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold" dir="ltr">{name}</span>
                      <span className="block text-sm text-muted">{fmt.id(f.mb)} {tr("مگابایت")}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
