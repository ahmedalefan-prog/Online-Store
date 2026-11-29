"use client";
import { useSession } from "@/lib/session";
import { Tag } from "./ui";

export function DueTag({ days, paid }: { days: number; paid?: boolean }) {
  const { fmt } = useSession();
  if (paid) return <Tag icon="check" tone="ok">پرداخت‌شده</Tag>;
  if (days < 0) return <Tag icon="alert" tone="danger">{`معوق ${fmt.id(-days)} روز`}</Tag>;
  if (days === 0) return <Tag icon="calendar" tone="warn">سررسید امروز</Tag>;
  return <Tag icon="calendar">{`${fmt.id(days)} روز دیگر`}</Tag>;
}
