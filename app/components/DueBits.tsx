"use client";
import { useSession } from "@/lib/session";
import { Tag } from "./ui";

export function DueTag({ days, paid }: { days: number; paid?: boolean }) {
  const { tr, fmt } = useSession();
  if (paid) return <Tag icon="check" tone="ok">{tr("پرداخت‌شده")}</Tag>;
  if (days < 0) return <Tag icon="alert" tone="danger">{tr("معوق {days} روز", { days: fmt.id(-days) })}</Tag>;
  if (days === 0) return <Tag icon="calendar" tone="warn">{tr("سررسید امروز")}</Tag>;
  return <Tag icon="calendar">{tr("{days} روز دیگر", { days: fmt.id(days) })}</Tag>;
}
