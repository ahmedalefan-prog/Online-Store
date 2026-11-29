"use client";
import Link from "next/link";
import type { Customer, Order, OrderStatus, PayStatus, Source } from "@/lib/types";
import { orderTotals, payStatus } from "@/lib/data/orders";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";
import { Money, Tag } from "./ui";
import type { Key } from "@/lib/i18n";

export const SOURCE_ICON: Record<Source, string> = { whatsapp: "chat", telegram: "share", instagram: "image", walkin: "user", other: "info" };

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

export function sourceKey(o: Pick<Order, "source" | "quick">): Key {
  return o.quick ? "src.quick" : (`src.${o.source}` as Key);
}

export function OrderRow({ order, customer, showDate }: { order: Order; customer?: Customer; showDate?: boolean }) {
  const { t, fmt } = useSession();
  const tot = orderTotals(order);
  const items = order.lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Link href={`/orders/${order.number}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-soft active:bg-line">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-soft text-muted"><Icon name={SOURCE_ICON[order.source]} size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-bold">{customer?.name ?? t("c.noCustomer")}</span>
          <Money v={tot.total} className="shrink-0 font-bold" />
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
          <bdi>{fmt.id(order.number)}</bdi>
          <span aria-hidden="true">·</span>
          <span>{t("c.items", { n: fmt.id(items) })}</span>
          <span aria-hidden="true">·</span>
          <span>{t(sourceKey(order))}</span>
          {showDate ? <><span aria-hidden="true">·</span><bdi>{fmt.date(order.date)}</bdi></> : null}
        </span>
        <span className="mt-1 flex flex-wrap gap-1"><StatusTag status={order.status} /><PayTag status={payStatus(order)} />{order.returns.length ? <Tag icon="undo" tone="neutral">{t("st.returned")}</Tag> : null}</span>
      </span>
    </Link>
  );
}
