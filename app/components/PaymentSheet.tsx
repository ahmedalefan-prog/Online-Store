"use client";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { Button, Chip, KV, Money, Notice, NumberField, TextField, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import type { OrderView, PaymentResult } from "@/lib/db/repositories/orders";
import { useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method } from "@/lib/types";

/** Record one incoming payment (no date: the data layer books it on today's business date, FR-46). */
export function PaymentSheet({ order, onClose, initialAmount, onPaid }: { order: OrderView; onClose: () => void; initialAmount?: number | null; onPaid?: () => void }) {
  const { tr, t, fmt } = useSession();
  const run = useRun();
  const errorText = useErrorText();
  const tot = order.totals;
  const nextInst = order.installments.filter((i) => i.paid < i.amount)[0];
  const base = initialAmount ?? (nextInst ? nextInst.amount - nextInst.paid : tot.remaining);
  const [amount, setAmount] = useState<number | null>(base || null);
  const [method, setMethod] = useState<Method>("cash");
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");

  const over = (amount ?? 0) > tot.remaining;
  const error = over ? tr("مبلغ از باقی‌مانده بیشتر است ({remaining})", { remaining: fmt.money(tot.remaining) }) : serverError;
  const reason = !amount ? tr("مبلغ پرداخت را وارد کنید") : over ? tr("مبلغ را کمتر کنید") : "";
  const label = tr("ثبت پرداخت {amount}", { amount: fmt.money(amount ?? 0) });

  async function submit() {
    if (reason || !amount) return;
    setBusy(true);
    setServerError("");
    const r = await run((x) => x.orders.recordPayment(order.number, { method, amount, reference: ref.trim() || undefined, note: note.trim() || undefined }));
    setBusy(false);
    if (r.ok) { setResult(r.value); onPaid?.(); } else setServerError(errorText(r.error));
  }

  return (
    <Sheet open onClose={onClose} title={result ? tr("پرداخت ثبت شد") : tr("ثبت پرداخت برای سفارش {number}", { number: fmt.id(order.number) })}
      footer={result ? <Button full size="lg" onClick={onClose}>{t("c.close")}</Button> : (
        <div className="space-y-1">
          <Button full size="lg" loading={busy} disabled={!!reason} onClick={submit}>{label}</Button>
          {reason ? <p className="text-center text-sm text-muted" role="status">{reason}</p> : null}
        </div>
      )}>
      {result ? (
        <div className="space-y-3 pt-2">
          <Notice icon="check">{tr("پرداخت ثبت شد")}<Sep />{tr("باقی‌مانده")} <Money v={result.remaining} /></Notice>
          {result.notes.map((n) => (
            <p key={n.seq} className="text-sm">
              {n.full ? tr("به قسط {n} اختصاص یافت", { n: fmt.id(n.seq) }) : tr("قسط {n} به‌طور بخشی پرداخت شد", { n: fmt.id(n.seq) })}<Sep /><Money v={n.amount} />
            </p>
          ))}
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          <KV k={tr("باقی‌مانده")} v={<Money v={tot.remaining} />} strong />
          {nextInst ? <p className="text-sm text-muted">{tr("قسط")} {fmt.id(nextInst.n)}  {tr("از")} {fmt.id(nextInst.of)}<Sep /><bdi>{fmt.dateI(nextInst.due)}</bdi><Sep /><Money v={nextInst.amount - nextInst.paid} /></p> : null}
          <NumberField label={tr("مبلغ پرداخت")} value={amount} onChange={(v) => { setAmount(v); setServerError(""); }} unit error={error} />
          <div role="radiogroup" aria-label={tr("روش پرداخت")} className="flex flex-wrap gap-2">
            {(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}
          </div>
          {method === "transfer" ? <TextField label={tr("کد پیگیری یا ۴ رقم آخر کارت")} value={ref} onChange={setRef} dir="ltr" /> : null}
          <TextField label={tr("یادداشت")} value={note} onChange={setNote} />
        </div>
      )}
    </Sheet>
  );
}

export function VoidPaymentSheet({ order, paymentId, onClose }: { order: OrderView; paymentId: string; onClose: () => void }) {
  const { tr, fmt, toast } = useSession();
  const run = useRun();
  const errorText = useErrorText();
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const p = order.payments.find((x) => x.id === paymentId);
  if (!p) return null;
  return (
    <Sheet open onClose={onClose} tone="danger" title={tr("ابطال پرداخت {p}", { p: fmt.dayMonthI(p.date) })}
      footer={<div className="flex gap-2">
        <Button variant="danger" full loading={busy} onClick={async () => {
          setTried(true);
          if (!reason.trim()) return;
          setBusy(true);
          const r = await run((x) => x.orders.voidPayment(order.number, paymentId, reason));
          setBusy(false);
          if (r.ok) { toast(tr("پرداخت باطل شد")); onClose(); } else setServerError(errorText(r.error));
        }}>{tr("ابطال پرداخت {p}", { p: fmt.dayMonthI(p.date) })}</Button>
        <Button variant="secondary" onClick={onClose}>{tr("انصراف")}</Button>
      </div>}>
      <div className="space-y-3 pt-2">
        <p className="text-sm text-muted">{tr("پرداخت")} <Money v={p.amount} />  {tr("برای سفارش")} <bdi>{fmt.id(order.number)}</bdi>  {tr("باطل می‌شود و در فهرست خط می‌خورد.")}</p>
        <TextField label={tr("دلیل ابطال (الزامی)")} value={reason} onChange={setReason} error={tried && !reason.trim() ? tr("دلیل ابطال را بنویسید") : serverError} />
      </div>
    </Sheet>
  );
}

/** Loads the order by number, then shows the payment sheet. Used by lists that only know the order number. */
export function PayForOrder({ number, amount, onClose, onPaid }: { number: number; amount?: number | null; onClose: () => void; onPaid?: () => void }) {
  const q = useQuery((r) => r.orders.getOrder(number), [number]);
  if (!q.data) return null;
  return <PaymentSheet order={q.data} initialAmount={amount} onClose={onClose} onPaid={onPaid} />;
}
