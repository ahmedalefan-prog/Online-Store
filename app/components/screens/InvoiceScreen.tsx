"use client";
import { useState } from "react";
import { isNative } from "@/lib/native/platform";
import { sharePdf } from "@/lib/native/pdf";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Button, Empty } from "@/components/ui";
import { useQuery } from "@/lib/data/provider";
import type { OrderLineView, OrderView } from "@/lib/db/repositories/orders";
import { useSession } from "@/lib/session";

const PAGE_ROWS = 12;

/** Self-contained HTML of the invoice pages for the native PDF printer (A5, styles copied from the page so the PDF matches the preview). */
function printHtml(els: HTMLElement[]): string {
  let css = "";
  for (const sheet of Array.from(document.styleSheets)) {
    try { for (const rule of Array.from(sheet.cssRules)) css += rule.cssText; } catch { /* cross-origin sheet */ }
  }
  return `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><style>@page { size: A5 portrait; margin: 10mm }${css}</style></head><body style="padding-top:0">${els.map((e) => e.outerHTML).join("")}</body></html>`;
}

export function InvoiceScreen({ number }: { number: number }) {
  const { tr } = useSession();
  const q = useQuery(async (r) => {
    const order = await r.orders.getOrder(number);
    const customer = order?.customerId ? await r.parties.getCustomer(order.customerId) : null;
    return { order, customerName: customer?.name ?? null };
  }, [number]);
  return (
    <QueryView q={q} rows={4}>
      {({ order, customerName }) => order ? <Invoice order={order} customerName={customerName} /> : (
        <Screen header={<DetailHeader title={tr("فاکتور")} backHref="/orders" />}><Empty text={tr("این سفارش پیدا نشد")} action={<Button href="/orders">{tr("بازگشت به سفارش‌ها")}</Button>} /></Screen>
      )}
    </QueryView>
  );
}

function Invoice({ order, customerName }: { order: OrderView; customerName: string | null }) {
  const { invFmt: f, toast, settings, fmt, tr } = useSession();
  const [share, setShare] = useState(false);
  const [sharing, setSharing] = useState(false);
  const tot = order.totals;
  const factor = f.cfg.money.factor;
  const n = (v: number) => f.num(v * factor);
  const lines: OrderLineView[] = order.lines;
  const total = tot.total;
  const paid = tot.paid;
  const remaining = tot.remaining;
  const pages: OrderLineView[][] = [];
  for (let i = 0; i < lines.length; i += PAGE_ROWS) pages.push(lines.slice(i, i + PAGE_ROWS));
  const unit = f.unit;
  const th = "px-1 py-1.5 text-start font-semibold";
  const td = "px-1 py-1.5 align-top";

  async function shareInvoice() {
    if (!isNative()) { setShare(true); return; }
    setSharing(true);
    try {
      const els = Array.from(document.querySelectorAll<HTMLElement>("[data-invoice-page]"));
      // PDF through the native printer (ADR-006); a PNG per page when the PDF path fails.
      const done = await sharePdf(printHtml(els), `invoice-${order.number}.pdf`, { title: tr("فاکتور {n}", { n: fmt.id(order.number) }), fallbackElements: () => els });
      if (done) toast(tr("فاکتور آماده شد؛ ارسال با خود شماست"));
    } catch {
      toast(tr("ساخت فاکتور انجام نشد؛ دوباره تلاش کنید"), "warn");
    } finally {
      setSharing(false);
    }
  }
  const channel = (name: string) => { setShare(false); toast(tr("فاکتور برای «{name}» آماده شد؛ برنامه چیزی را خودکار نمی‌فرستد", { name: tr(name) })); };

  return (
    <Screen
      header={<DetailHeader title={tr("فاکتور {n}", { n: fmt.id(order.number) })} backHref={`/orders/view/?n=${order.number}`} />}
      bar={<div className="grid grid-cols-[1fr_auto] gap-2"><Button size="lg" icon="share" loading={sharing} onClick={() => void shareInvoice()}>{tr("ارسال فاکتور {n}", { n: fmt.id(order.number) })}</Button><Button size="lg" variant="secondary" icon="file" onClick={() => (isNative() ? void shareInvoice() : toast(tr("PDF فاکتور ذخیره شد")))}>{tr("ذخیره PDF")}</Button></div>}
      barHeight="6.5rem"
    >
      <div className="space-y-4 bg-line px-3 py-4">
        {pages.map((rows, pi) => (
          <article key={pi} data-invoice-page className="mx-auto w-full rounded-sm border border-line bg-white p-4 text-[12px] leading-6 shadow-sm" aria-label={`صفحهٔ ${f.id(pi + 1)} از ${f.id(pages.length)}`}>
            {pi === 0 ? (
              <header className="mb-3 flex items-start gap-3 border-b border-line pb-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-soft text-base font-semibold text-muted" aria-hidden="true">ی</span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold">{settings.shopName}</p>
                  <p><bdi dir="ltr">{f.digits(settings.shopPhone)}</bdi></p>
                  <p className="text-muted">{f.digits(settings.shopAddress)}</p>
                </div>
              </header>
            ) : null}
            {pi === 0 ? (
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">فاکتور شمارهٔ <bdi>{f.id(order.number)}</bdi></p>
                  <p>تاریخ: <bdi>{f.dateI(order.date)}</bdi></p>
                </div>
                <p>مشتری: <strong>{customerName ?? "مشتری حضوری"}</strong></p>
              </div>
            ) : null}
            <p className="mb-1 text-xs text-muted">مبالغ جدول به {unit}</p>
            <table className="w-full table-fixed border-collapse">
              <caption className="sr-only">اقلام فاکتور</caption>
              <colgroup><col className="w-[26%]" /><col className="w-[20%]" /><col className="w-[8%]" /><col className="w-[16%]" /><col className="w-[12%]" /><col className="w-[18%]" /></colgroup>
              <thead className="border-b border-ink text-xs"><tr>
                <th scope="col" className={th}>کالا</th><th scope="col" className={th}>سایز | رنگ</th><th scope="col" className={th}>تعداد</th>
                <th scope="col" className={th}>قیمت واحد</th><th scope="col" className={th}>تخفیف</th><th scope="col" className={th}>مبلغ</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((l) => {
                  return (
                    <tr key={l.id}>
                      <td className={`${td} break-words`}>{l.productName}</td>
                      <td className={`${td} break-words`}><span className="block"><bdi>{f.id(l.size)}</bdi></span><span className="block text-muted">{l.color}</span></td>
                      <td className={td}><bdi>{f.id(l.qty)}</bdi></td>
                      <td className={td}><bdi>{n(l.unitPrice)}</bdi></td>
                      <td className={td}><bdi>{l.discount ? n(l.discount) : "—"}</bdi></td>
                      <td className={`${td} font-semibold`}><bdi>{n(l.qty * l.unitPrice - l.discount)}</bdi></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {pi === pages.length - 1 ? (
              <div className="mt-3 space-y-0.5 border-t border-ink pt-2">
                {order.invoiceDiscount > 0 ? <p className="flex justify-between"><span>تخفیف فاکتور</span><bdi>{f.money(order.invoiceDiscount)}</bdi></p> : null}
                {order.deliveryFee > 0 ? <p className="flex justify-between"><span>هزینهٔ ارسال</span><bdi>{f.money(order.deliveryFee)}</bdi></p> : null}
                <p className="flex justify-between text-sm font-semibold"><span>جمع کل</span><bdi>{f.money(total)}</bdi></p>
                <p className="flex justify-between"><span>پرداخت‌شده</span><bdi>{f.money(paid)}</bdi></p>
                <p className="flex justify-between font-semibold"><span>باقی‌مانده</span><bdi>{f.money(remaining)}</bdi></p>
              </div>
            ) : null}
            {pi === pages.length - 1 && order.installments.length > 0 ? (
              <div className="mt-3">
                <p className="mb-1 font-semibold">اقساط</p>
                <table className="w-full border-collapse text-xs">
                  <thead className="border-b border-ink"><tr><th scope="col" className={th}>قسط</th><th scope="col" className={th}>سررسید</th><th scope="col" className={th}>مبلغ ({unit})</th><th scope="col" className={th}>وضعیت</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {order.installments.map((i) => (
                      <tr key={i.id}><td className={td}><bdi>{f.id(i.n)}</bdi> از <bdi>{f.id(i.of)}</bdi></td><td className={td}><bdi>{f.dateI(i.due)}</bdi></td><td className={td}><bdi>{n(i.amount)}</bdi></td><td className={td}>{i.paid >= i.amount ? "پرداخت‌شده" : "پرداخت‌نشده"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {pi === pages.length - 1 ? <p className="mt-3 border-t border-line pt-2 text-center text-muted">{settings.shopFooter}</p> : null}
            {pages.length > 1 ? <p className="mt-2 text-center text-xs text-muted">صفحهٔ <bdi>{f.id(pi + 1)}</bdi> از <bdi>{f.id(pages.length)}</bdi></p> : null}
          </article>
        ))}
      </div>
      <Sheet open={share} onClose={() => setShare(false)} title={tr("ارسال فاکتور")}>
        <ul className="space-y-1 pt-2">
          {[["واتساپ", "chat"], ["تلگرام", "share"], ["ذخیره در فایل", "download"], ["کپی", "copy"]].map(([name, icon]) => (
            <li key={name}><button type="button" onClick={() => channel(name)} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-start font-semibold hover:bg-soft active:bg-line"><Icon name={icon} className="text-blue-text" />{tr(name)}</button></li>
          ))}
        </ul>
        <p className="pt-2 text-sm text-muted">{tr("برنامه فقط فایل را آماده می‌کند؛ ارسال با خود شماست.")}</p>
      </Sheet>
    </Screen>
  );
}
