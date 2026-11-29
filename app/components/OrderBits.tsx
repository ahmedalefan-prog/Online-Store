"use client";
import Link from "next/link";
import type { Customer, Order, OrderStatus, PayStatus, Source } from "@/lib/types";
import { orderTotals, payStatus } from "@/lib/data/orders";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";
import { Money, Tag, Sep } from "./ui";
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

/** Compact status text with a small icon (never colour alone). Orange only where the money is still owed. */
export function StatusLine({ order }: { order: Order }) {
  const { t } = useSession();
  const ps = payStatus(order);
  const st = { new: { icon: "pause", key: "st.new" as Key }, delivered: { icon: "check", key: "st.delivered" as Key }, cancelled: { icon: "x", key: "st.cancelled" as Key } }[order.status];
  const pay = ps ? { unpaid: { icon: "alert", key: "pay.unpaid" as Key, warn: true }, partial: { icon: "half", key: "pay.partial" as Key, warn: true }, paid: { icon: "check", key: "pay.paid" as Key, warn: false } }[ps] : null;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs">
      <span className={`inline-flex items-center gap-1 ${order.status === "cancelled" ? "font-semibold text-danger" : "text-muted"}`}><Icon name={st.icon} size={14} />{t(st.key)}</span>
      {pay ? <span className={`inline-flex items-center gap-1 ${pay.warn ? "font-semibold text-orange-text" : "text-muted"}`}><Icon name={pay.icon} size={14} />{t(pay.key)}</span> : null}
      {order.returns.length ? <span className="inline-flex items-center gap-1 text-muted"><Icon name="undo" size={14} />{t("st.returned")}</span> : null}
    </span>
  );
}

/** One compact row inside a shared white surface (hairline dividers come from the parent). */
export function OrderRow({ order, customer, showDate }: { order: Order; customer?: Customer; showDate?: boolean }) {
  const { t, fmt } = useSession();
  const tot = orderTotals(order);
  const items = order.lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Link href={`/orders/${order.number}`} className="flex min-h-16 items-start justify-between gap-3 px-4 py-2.5 hover:bg-soft active:bg-line">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold leading-snug">{customer?.name ?? t("c.noCustomer")}</span>
        <span className="flex flex-wrap items-center text-xs leading-snug text-muted">
          <span>{t("orders.number", { n: fmt.id(order.number) })}</span>
          <Sep />
          <span>{t("c.items", { n: fmt.id(items) })}</span>
          <Sep />
          <span>{t(sourceKey(order))}</span>
          {showDate ? <><Sep /><bdi>{fmt.date(order.date)}</bdi></> : null}
        </span>
        <StatusLine order={order} />
      </span>
      <Money v={tot.total} className="shrink-0 pt-0.5 font-semibold" />
    </Link>
  );
}
