"use client";
import { Sheet } from "@/components/Sheet";
import { Button, Notice } from "@/components/ui";
import { useActions } from "@/lib/data/store";
import { useSession } from "@/lib/session";
import type { Customer } from "@/lib/types";

export type ReminderRow = { orderNumber: number; n: number; amount: number; due: string; overdue: boolean };

export function ReminderSheet({ customer, row, onClose, noWhatsapp }: { customer: Customer; row: ReminderRow; onClose: () => void; noWhatsapp?: boolean }) {
  const { fmt, toast, settings } = useSession();
  const actions = useActions();
  const first = customer.name.split(" ")[0];
  const text = `سلام ${first} جان، قسط ${fmt.id(row.n)} سفارش ${fmt.id(row.orderNumber)} به مبلغ ${fmt.money(row.amount)} در تاریخ ${fmt.date(row.due)} ${row.overdue ? "سررسید شده بود" : "سررسید می‌شود"}. ${settings.shopName}`;
  return (
    <Sheet open onClose={onClose} title="یادآوری واتساپ"
      footer={
        <Button full size="lg" icon="chat" onClick={() => {
          actions.markReminder(customer.id);
          toast(noWhatsapp ? "متن کپی شد؛ از منوی اشتراک‌گذاری بفرستید" : "پیام آماده شد؛ ارسال با خود شماست");
          onClose();
        }}>{noWhatsapp ? "اشتراک‌گذاری متن" : "باز کردن واتساپ"}</Button>
      }>
      <div className="space-y-3 pt-2">
        <p className="text-sm text-muted">متن آماده برای <strong>{customer.name}</strong>؛ پیش از ارسال بخوانید. برنامه چیزی را خودکار نمی‌فرستد.</p>
        <p className="rounded-lg border border-line bg-surface p-3 leading-8">{text}</p>
        {noWhatsapp ? <Notice tone="warn">واتساپ روی این گوشی پیدا نشد. متن کپی می‌شود و می‌توانید با هر برنامه‌ای بفرستید.</Notice> : null}
      </div>
    </Sheet>
  );
}
