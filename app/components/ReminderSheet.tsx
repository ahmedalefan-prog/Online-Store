"use client";
import { Sheet } from "@/components/Sheet";
import { Button, Notice } from "@/components/ui";
import { useRun } from "@/lib/data/provider";
import { isNative } from "@/lib/native/platform";
import { shareText } from "@/lib/native/share";
import { useSession } from "@/lib/session";
type Customer = { id: string; name: string; phone?: string };

export type ReminderRow = { orderNumber: number; n: number; amount: number; due: string; overdue: boolean; installmentId?: string };

export function ReminderSheet({ customer, row, onClose, noWhatsapp }: { customer: Customer; row: ReminderRow; onClose: () => void; noWhatsapp?: boolean }) {
  const { tr, fmt, toast, settings } = useSession();
  const run = useRun();
  const first = customer.name.split(" ")[0];
  // i18n:keep message to the customer, always Persian
  const text = `سلام ${first} جان، قسط ${fmt.id(row.n)} سفارش ${fmt.id(row.orderNumber)} به مبلغ ${fmt.money(row.amount)} در تاریخ ${fmt.dateI(row.due)} ${row.overdue ? "سررسید شده بود" : "سررسید می‌شود"}. ${settings.shopName}`;
  return (
    <Sheet open onClose={onClose} title={tr("یادآوری واتساپ")}
      footer={
        <Button full size="lg" icon="chat" onClick={async () => {
          if (isNative()) {
            // Real Android share sheet: the owner picks WhatsApp (or anything else) and presses send.
            if (!(await shareText(text, tr("یادآوری واتساپ")))) { onClose(); return; }
            await run((r) => r.parties.markReminder(customer.id, row.installmentId));
            toast(tr("پیام آماده شد؛ ارسال با خود شماست"));
            onClose();
            return;
          }
          await run((r) => r.parties.markReminder(customer.id, row.installmentId));
          toast(noWhatsapp ? tr("متن کپی شد؛ از منوی اشتراک‌گذاری بفرستید") : tr("پیام آماده شد؛ ارسال با خود شماست"));
          onClose();
        }}>{noWhatsapp ? tr("اشتراک‌گذاری متن") : tr("باز کردن واتساپ")}</Button>
      }>
      <div className="space-y-3 pt-2">
        <p className="text-sm text-muted">{tr("متن آماده برای")} <strong>{customer.name}</strong>{tr("؛ پیش از ارسال بخوانید. برنامه چیزی را خودکار نمی‌فرستد.")}</p>
        <p className="rounded-lg border border-line bg-surface p-3 leading-8">{text}</p>
        {noWhatsapp ? <Notice tone="warn">{tr("واتساپ روی این گوشی پیدا نشد. متن کپی می‌شود و می‌توانید با هر برنامه‌ای بفرستید.")}</Notice> : null}
      </div>
    </Sheet>
  );
}
