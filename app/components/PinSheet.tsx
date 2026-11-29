"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toLatinDigits } from "@/lib/format";
import { useSession, type PinRequest } from "@/lib/session";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { NewPinFields, pinPairOk } from "./NewPin";
import { Button, Notice } from "./ui";

type Mode = "enter" | "forgot" | "new";

function PinBody({ req, onClose, setMode }: { req: PinRequest; onClose: () => void; setMode: (m: Mode) => void }) {
  const { tr, fmt, settings } = useSession();
  const sp = useSearchParams();
  const initial = sp.get("state");
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(initial === "wrong");
  const [left, setLeft] = useState(4);
  const [lock, setLock] = useState(initial === "locked" ? 30 : 0);
  const locked = lock > 0;

  useEffect(() => {
    if (lock <= 0) return;
    const id = setInterval(() => setLock((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lock]);

  function submit(v: string) {
    if (toLatinDigits(v) === settings.pin) {
      onClose();
      req.onSuccess?.();
      return;
    }
    setWrong(true);
    setValue("");
    setLeft((l) => {
      if (l <= 1) {
        setLock(30);
        return 4;
      }
      return l - 1;
    });
  }
  function press(d: string) {
    if (locked) return;
    const next = (value + d).slice(0, 4);
    setValue(next);
    setWrong(false);
    if (next.length === 4) submit(next);
  }

  return (
    <div className="space-y-4 pt-2">
      <p className="text-sm text-muted">{req.reason}</p>
      <div className={`flex justify-center gap-4 py-2 ${wrong ? "animate-shake" : ""}`} role="img" aria-label={`${fmt.id(value.length)} / ${fmt.id(4)}`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`size-4 rounded-full border-2 ${i < value.length ? "border-ink bg-ink" : wrong ? "border-danger" : "border-muted"}`} />
        ))}
      </div>
      <p className={`min-h-6 text-center text-sm font-semibold ${wrong || locked ? "text-danger" : "text-muted"}`} role="status">
        {locked ? tr("{lock} ثانیه صبر کنید", { lock: fmt.id(lock) }) : wrong ? tr("رمز اشتباه است، {left} تلاش باقی مانده", { left: fmt.id(left) }) : " "}
      </p>
      <div className="mx-auto grid max-w-64 grid-cols-3 gap-2" dir="ltr">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" disabled={locked} onClick={() => press(d)} className="min-h-14 rounded-xl border border-line bg-panel text-xl font-bold hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface">
            {fmt.digits(d)}
          </button>
        ))}
        <span />
        <button type="button" disabled={locked} onClick={() => press("0")} className="min-h-14 rounded-xl border border-line bg-panel text-xl font-bold hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface">{fmt.digits("0")}</button>
        <button type="button" aria-label={tr("پاک کردن یک رقم")} disabled={locked || value.length === 0} onClick={() => setValue((v) => v.slice(0, -1))} className="flex min-h-14 items-center justify-center rounded-xl border border-line bg-panel hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface"><Icon name="x" /></button>
      </div>
      <Button full size="lg" disabled={locked || value.length < 4} onClick={() => submit(value)}>{req.action}</Button>
      <div className="text-center">
        <button type="button" onClick={() => setMode("forgot")} className="min-h-11 px-3 text-sm font-semibold text-accent underline">{tr("رمز را فراموش کرده‌اید؟")}</button>
      </div>
    </div>
  );
}

/** Forgotten PIN: prove it is the owner with the phone's own lock, then choose a new PIN. Nothing else is asked. */
function ForgotBody({ mode, setMode, onClose, onBack }: { mode: "forgot" | "new"; setMode: (m: Mode) => void; onClose: () => void; onBack: () => void }) {
  const { tr, setSettings, toast } = useSession();
  const sp = useSearchParams();
  const [failed, setFailed] = useState(sp.get("state") === "forgot-failed");
  const [pin, setPin] = useState({ a: "", b: "" });
  if (mode === "forgot") {
    return (
      <div className="space-y-4 pt-2">
        <p className="text-sm text-muted">{tr("برای تعیین رمز جدید، ابتدا با اثر انگشت یا قفل گوشی تأیید کنید که خودتان هستید.")}</p>
        <div className="flex justify-center py-2" aria-hidden="true"><span className="flex size-20 items-center justify-center rounded-full border-2 border-line bg-surface text-accent"><Icon name="fingerprint" size={44} /></span></div>
        {failed ? <Notice tone="danger">{tr("تأیید انجام نشد. دوباره تلاش کنید.")}</Notice> : null}
        <Button full size="lg" icon="fingerprint" onClick={() => { setFailed(false); setMode("new"); }}>{tr("تأیید با قفل گوشی")}</Button>
        <Button full variant="secondary" onClick={onBack}>{tr("بازگشت به وارد کردن رمز")}</Button>
      </div>
    );
  }
  return (
    <div className="space-y-4 pt-2">
      <Notice tone="info" icon="check">{tr("با قفل گوشی تأیید شد. رمز جدید را دو بار وارد کنید.")}</Notice>
      <NewPinFields value={pin} onChange={setPin} />
      <Button full size="lg" disabled={!pinPairOk(pin.a, pin.b)} onClick={() => { setSettings({ pin: pin.a }); onClose(); toast(tr("رمز جدید ثبت شد"), "ok"); }}>{tr("ثبت رمز جدید")}</Button>
      {!pinPairOk(pin.a, pin.b) ? <p className="text-center text-sm text-muted">{tr("دکمه وقتی فعال می‌شود که دو رمز چهار رقمی یکسان باشند.")}</p> : null}
    </div>
  );
}

/** Controlled PIN sheet. The session-level one serves the privacy eye; S23 mounts its own. */
export function PinSheet({ open, req, onClose }: { open: boolean; req: PinRequest; onClose: () => void }) {
  const { tr } = useSession();
  const sp = useSearchParams();
  const st = sp.get("state");
  const [mode, setMode] = useState<Mode>(st === "forgot" ? "forgot" : st === "forgot-new" ? "new" : "enter");
  const close = () => { setMode("enter"); onClose(); };
  return (
    <Sheet open={open} onClose={() => { close(); req.onCancel?.(); }} title={mode === "enter" ? tr("رمز حریم خصوصی را وارد کنید") : mode === "forgot" ? tr("فراموشی رمز") : tr("رمز جدید")}>
      {open ? (mode === "enter" ? <PinBody req={req} onClose={close} setMode={setMode} /> : <ForgotBody mode={mode} setMode={setMode} onClose={close} onBack={() => setMode("enter")} />) : null}
    </Sheet>
  );
}

export function GlobalPin() {
  const { pin, closePin } = useSession();
  if (!pin) return null;
  return <PinSheet open req={pin} onClose={closePin} />;
}
