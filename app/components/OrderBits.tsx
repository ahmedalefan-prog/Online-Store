"use client";
import Link from "next/link";
import type { OrderListItem } from "@/lib/db/repositories/orders";
import { diffDaysIso, tehranDate } from "@/lib/domain/dates";
import { useSession } from "@/lib/session";
import type { OrderStatus, PayStatus, Source } from "@/lib/types";
import { Money, Tag, Sep } from "./ui";
import type { Key } from "@/lib/i18n";

export const SOURCE_ICON: Record<Source, string> = { whatsapp: "chat", telegram: "share", instagram: "image", walkin: "user", other: "info" };
export const orderHref = (n: number, extra = "") => `/orders/view/?n=${n}${extra}`;

export function StatusTag({ status }: { status: OrderStatus }) {
  const { t } = useSession();
  const map = {
    new: { icon: "pause", tone: "neutral" as const, key: "st.new" as Key },
    delivered: { icon: "check", tone: "ok" as const, key: "st.delivered" as Key },
    cancelled: { icon: "x", tone: "danger" as const, key: "st.cancelled" as Key },
  }[status];
  return <Tag icon={map.icon} tone={map.tone}>{t(map.key)}</Tag>;
}
export function PayTag({ status }: { status: PayStatus | null }) {
  const { t } = useSession();
  if (!status) return null;
  const map = {
    unpaid: { icon: "alert", tone: "warn" as const, key: "pay.unpaid" as Key },
    partial: { icon: "coins", tone: "warn" as const, key: "pay.partial" as Key },
    paid: { icon: "check", tone: "ok" as const, key: "pay.paid" as Key },
  }[status];
  return <Tag icon={map.icon} tone={map.tone}>{t(map.key)}</Tag>;
}

export function sourceKey(o: { source: Source; quick?: boolean }): Key {
  return o.quick ? "src.quick" : (`src.${o.source}` as Key);
}

/** The one pill a row may carry: only when something is still outstanding. Orange = money owed, blue = paid and waiting for delivery. */
export function OutstandingPill({ order }: { order: Pick<OrderListItem, "status" | "payStatus" | "remaining"> }) {
  const { tr, t, fmt } = useSession();
  if (order.payStatus === "unpaid") return <Tag tone="warn" icon="alert">{t("pay.unpaid")}</Tag>;
  if (order.payStatus === "partial") return <Tag tone="warn" icon="half">{tr("{n} مانده", { n: fmt.amount(order.remaining) })}</Tag>;
  if (order.status === "new" && order.payStatus === "paid") return <Tag tone="info" icon="truck">{tr("منتظر تحویل")}</Tag>;
  return null;
}

/** Two lines. Line 1: customer + total. Line 2 (muted): number, source, items, age; the outstanding pill at the end. */
export function OrderRow({ order, showDate, showAge }: { order: OrderListItem; showDate?: boolean; showAge?: boolean }) {
  const { tr, t, fmt } = useSession();
  const walkIn = !order.customerName && (order.quick || order.source === "walkin");
  const age = showAge && order.status !== "cancelled" ? diffDaysIso(tehranDate(new Date()), order.date) : 0;
  return (
    <Link href={orderHref(order.number)} className="block min-h-16 px-4 py-2.5 hover:bg-soft active:bg-line">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold leading-snug">{order.customerName ?? (walkIn ? tr("فروش حضوری") : t("c.noCustomer"))}</span>
        <Money v={order.total} className="shrink-0 font-semibold" />
      </span>
      <span className="mt-0.5 flex min-h-6 items-center justify-between gap-2 text-xs leading-snug text-muted">
        <span className="min-w-0 truncate">
          <bdi dir="ltr">#{fmt.id(order.number)}</bdi>
          {walkIn ? null : <><Sep /><span>{t(sourceKey(order))}</span></>}
          <Sep /><span>{t("c.items", { n: fmt.id(order.lineCount) })}</span>
          {showDate ? <><Sep /><bdi>{fmt.dateI(order.date)}</bdi></> : null}
          {age > 1 ? <><Sep /><span className="font-semibold text-muted-strong">{tr("{n} روز", { n: fmt.id(age) })}</span></> : null}
        </span>
        <span className="shrink-0"><OutstandingPill order={order} /></span>
      </span>
    </Link>
  );
}
