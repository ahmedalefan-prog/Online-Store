"use client";
import { useState } from "react";
import { DateField } from "@/components/DateField";
import { Sheet } from "@/components/Sheet";
import { Button, Chip, KV, Money, Notice, NumberField, TextField, Sep } from "@/components/ui";
import { allocate, orderTotals } from "@/lib/data/orders";
import { useActions } from "@/lib/data/store";
import { TODAY } from "@/lib/jalali";
import { useSession } from "@/lib/session";
import type { Key } from "@/lib/i18n";
import type { Method, Order } from "@/lib/types";

type Result = { notes: { n: number; of: number; amount: number; full: boolean }[]; remaining: number };

export function PaymentSheet({ order, onClose, initialAmount, uiState, onPaid }: { order: Order; onClose: () => void; initialAmount?: number | null; uiState?: string | null; onPaid?: () => void }) {
  const { tr, t, fmt } = useSession();
  const actions = useActions();
  const tot = orderTotals(order);
  const nextInst = order.installments.filter((i) => i.paid < i.amount).sort((a, b) => a.n - b.n)[0];
  const base = initialAmount ?? (nextInst ? nextInst.amount - nextInst.paid : tot.remaining);
  const seed = uiState === "invalid-amount" ? tot.remaining + 300_000 : uiState === "installment-allocation" ? 500_000 : uiState === "empty-amount" ? null : base || null;
  const [amount, setAmount] = useState<number | null>(seed);
  const [method, setMethod] = useState<Method>("cash");
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(TODAY);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Result | null>(() => {
    if (uiState !== "installment-allocation") return null;
    const a = allocate(order.installments, 500_000);
    return { notes: a.notes, remaining: tot.remaining - 500_000 };
  });

  const over = (amount ?? 0) > tot.remaining;
  const error = over ? tr("مبلغ از باقی‌مانده بیشتر است ({remaining})", { remaining: fmt.money(tot.remaining) }) : "";
  const reason = !amount ? tr("مبلغ پرداخت را وارد کنید") : over ? tr("مبلغ را کمتر کنید") : "";
  const label = tr("ثبت پرداخت {amount}", { amount: fmt.money(amount ?? 0) });

  function submit() {
    if (reason || !amount) return;
    const r = actions.recordPayment(order.number, { amount, method, ref: ref || undefined, date, note: note || undefined });
    setResult(r);
    onPaid?.();
  }

  return (
    <Sheet open onClose={onClose} title={result ? tr("پرداخت ثبت شد") : tr("ثبت پرداخت برای سفارش {number}", { number: fmt.id(order.number) })}
      footer={result ? <Button full size="lg" onClick={onClose}>{t("c.close")}</Button> : (
        <div className="space-y-1">
          <Button full size="lg" disabled={!!reason} onClick={submit}>{label}</Button>
          {reason ? <p className="text-center text-sm text-muted" role="status">{reason}</p> : null}
        </div>
      )}>
      {result ? (
        <div className="space-y-3 pt-2">
          <Notice icon="check">{tr("پرداخت ثبت شد")}<Sep />{tr("باقی‌مانده")} <Money v={result.remaining} /></Notice>
          {result.notes.map((n) => (
            <p key={n.n} className="text-sm">
              {n.full ? tr("به قسط {n} اختصاص یافت", { n: fmt.id(n.n) }) : tr("قسط {n} به‌طور بخشی پرداخت شد", { n: fmt.id(n.n) })}<Sep /><Money v={n.amount} />
            </p>
          ))}
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          <KV k={tr("باقی‌مانده")} v={<Money v={tot.remaining} />} strong />
          {nextInst ? <p className="text-sm text-muted">{tr("قسط")} {fmt.id(nextInst.n)}  {tr("از")} {fmt.id(nextInst.of)}<Sep /><bdi>{fmt.date(nextInst.due)}</bdi><Sep /><Money v={nextInst.amount - nextInst.paid} /></p> : null}
          <NumberField label={tr("مبلغ پرداخت")} value={amount} onChange={setAmount} unit error={error} />
          <div role="radiogroup" aria-label={tr("روش پرداخت")} className="flex flex-wrap gap-2">
            {(["cash", "card", "transfer"] as Method[]).map((m) => <Chip key={m} selected={method === m} onClick={() => setMethod(m)}>{t(`m.${m}` as Key)}</Chip>)}
          </div>
          {method === "transfer" ? <TextField label={tr("کد پیگیری یا ۴ رقم آخر کارت")} value={ref} onChange={setRef} dir="ltr" /> : null}
          <DateField label={tr("تاریخ پرداخت")} value={date} onChange={(v) => setDate(v > TODAY ? TODAY : v)} />
          <TextField label={tr("یادداشت")} value={note} onChange={setNote} />
        </div>
      )}
    </Sheet>
  );
}

export function VoidPaymentSheet({ order, paymentId, onClose }: { order: Order; paymentId: string; onClose: () => void }) {
  const { tr, fmt, toast } = useSession();
  const actions = useActions();
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const p = order.payments.find((x) => x.id === paymentId);
  if (!p) return null;
  return (
    <Sheet open onClose={onClose} tone="danger" title={tr("ابطال پرداخت {p}", { p: fmt.dayMonth(p.date) })}
      footer={<div className="flex gap-2">
        <Button variant="danger" full onClick={() => {
          setTried(true);
          if (!reason.trim()) return;
          actions.voidPayment(order.number, paymentId, reason);
          toast(tr("پرداخت باطل شد"));
          onClose();
        }}>{tr("ابطال پرداخت {p}", { p: fmt.dayMonth(p.date) })}</Button>
        <Button variant="secondary" onClick={onClose}>{tr("انصراف")}</Button>
      </div>}>
      <div className="space-y-3 pt-2">
        <p className="text-sm text-muted">{tr("پرداخت")} <Money v={p.amount} />  {tr("برای سفارش")} <bdi>{fmt.id(order.number)}</bdi>  {tr("باطل می‌شود و در فهرست خط می‌خورد.")}</p>
        <TextField label={tr("دلیل ابطال (الزامی)")} value={reason} onChange={setReason} error={tried && !reason.trim() ? tr("دلیل ابطال را بنویسید") : ""} />
      </div>
    </Sheet>
  );
}
