"use client";
import { useEffect, useState } from "react";
import { useRepo } from "@/lib/data/provider";
import { LOCKOUT_FREE_ATTEMPTS } from "@/lib/domain/lockout";
import { authenticateOwner } from "@/lib/native/biometric";
import { isNative } from "@/lib/native/platform";
import { useSession, type PinRequest } from "@/lib/session";
import { useErrorText } from "./errors";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { NewPinFields, pinPairOk } from "./NewPin";
import { Button, Notice } from "./ui";

type Mode = "enter" | "forgot" | "new";

function PinBody({ req, onClose, setMode }: { req: PinRequest; onClose: () => void; setMode: (m: Mode) => void }) {
  const { tr, fmt } = useSession();
  const repo = useRepo();
  const errorText = useErrorText();
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(false);
  const [left, setLeft] = useState(LOCKOUT_FREE_ATTEMPTS + 1);
  const [lock, setLock] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const locked = lock > 0;

  // A lock-out from earlier (it survives restarts, SEC-02) shows its countdown at once.
  useEffect(() => {
    let alive = true;
    repo.deviceLocal.getDeviceLocal().then((d) => {
      if (!alive || !d.pinLockedUntil) return;
      const s = Math.ceil((Date.parse(d.pinLockedUntil) - Date.now()) / 1000);
      if (s > 0) setLock(s);
    }, () => {});
    return () => { alive = false; };
  }, [repo]);
  useEffect(() => {
    if (lock <= 0) return;
    const id = setInterval(() => setLock((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lock]);

  async function submit(v: string) {
    if (busy || locked) return;
    setBusy(true);
    setProblem("");
    try {
      const r = await repo.deviceLocal.verifyPin(v);
      if (r.ok) {
        onClose();
        req.onSuccess?.();
        return;
      }
      setWrong(true);
      setValue("");
      if (r.locked) setLock(r.retryAfterSeconds);
      setLeft(Math.max(0, LOCKOUT_FREE_ATTEMPTS + 1 - r.failures));
    } catch (e) {
      setValue("");
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function press(d: string) {
    if (locked || busy) return;
    const next = (value + d).slice(0, 4);
    setValue(next);
    setWrong(false);
    if (next.length === 4) void submit(next); // 4 digits = submit (the PIN is exactly 4 digits)
  }

  return (
    <div className="space-y-4 pt-2">
      <p className="text-sm text-muted">{req.reason}</p>
      <div className={`flex justify-center gap-4 py-2 ${wrong ? "animate-shake" : ""}`} role="img" aria-label={`${fmt.id(value.length)} / ${fmt.id(4)}`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`size-4 rounded-full border-2 ${i < value.length ? "border-ink bg-ink" : wrong ? "border-danger" : "border-muted"}`} />
        ))}
      </div>
      <p className={`min-h-6 text-center text-sm font-semibold ${wrong || locked || problem ? "text-danger" : "text-muted"}`} role="status">
        {problem ? problem : locked ? tr("{lock} ثانیه صبر کنید", { lock: fmt.id(lock) }) : wrong ? tr("رمز اشتباه است، {left} تلاش باقی مانده", { left: fmt.id(left) }) : " "}
      </p>
      <div className="mx-auto grid max-w-64 grid-cols-3 gap-2" dir="ltr">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" disabled={locked || busy} onClick={() => press(d)} className="min-h-14 card text-base font-semibold hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface">
            {fmt.digits(d)}
          </button>
        ))}
        <span />
        <button type="button" disabled={locked || busy} onClick={() => press("0")} className="min-h-14 card text-base font-semibold hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface">{fmt.digits("0")}</button>
        <button type="button" aria-label={tr("پاک کردن یک رقم")} disabled={locked || busy || value.length === 0} onClick={() => setValue((v) => v.slice(0, -1))} className="flex min-h-14 items-center justify-center card hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface"><Icon name="x" /></button>
      </div>
      <Button full size="lg" loading={busy} disabled={locked || value.length < 4} onClick={() => void submit(value)}>{req.action}</Button>
      <div className="text-center">
        <button type="button" onClick={() => setMode("forgot")} className="min-h-11 px-3 text-sm font-semibold text-blue-text underline">{tr("رمز را فراموش کرده‌اید؟")}</button>
      </div>
    </div>
  );
}

/** Forgotten PIN: prove it is the owner with the phone's own lock (BiometricPrompt), then choose a new PIN. Nothing else is asked. */
function ForgotBody({ mode, setMode, onClose, onBack }: { mode: "forgot" | "new"; setMode: (m: Mode) => void; onClose: () => void; onBack: () => void }) {
  const { tr, toast } = useSession();
  const repo = useRepo();
  const errorText = useErrorText();
  const [failed, setFailed] = useState<"" | "failed" | "no-lock">("");
  const [checking, setChecking] = useState(false);
  const [pin, setPin] = useState({ a: "", b: "" });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function verify() {
    setChecking(true);
    setFailed("");
    const r = await authenticateOwner({ title: tr("تأیید هویت"), reason: tr("برای تعیین رمز جدید، ابتدا با اثر انگشت یا قفل گوشی تأیید کنید که خودتان هستید."), cancel: tr("انصراف") });
    setChecking(false);
    // In the browser preview there is no phone lock to ask: the demo continues.
    if (r === "ok" || (!isNative() && r === "no-device-lock")) setMode("new");
    else setFailed(r === "no-device-lock" ? "no-lock" : "failed");
  }
  async function save() {
    setSaving(true);
    setProblem("");
    try {
      await repo.deviceLocal.resetPinAfterDeviceAuth(pin.a);
      onClose();
      toast(tr("رمز جدید ثبت شد"), "ok");
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setSaving(false);
    }
  }
  if (mode === "forgot") {
    return (
      <div className="space-y-4 pt-2">
        <p className="text-sm text-muted">{tr("برای تعیین رمز جدید، ابتدا با اثر انگشت یا قفل گوشی تأیید کنید که خودتان هستید.")}</p>
        <div className="flex justify-center py-2" aria-hidden="true"><span className="flex size-20 items-center justify-center rounded-full border-2 border-line bg-surface text-ink"><Icon name="fingerprint" size={44} /></span></div>
        {failed === "failed" ? <Notice tone="danger">{tr("تأیید انجام نشد. دوباره تلاش کنید.")}</Notice> : null}
        {failed === "no-lock" ? <Notice tone="danger">{tr("این گوشی قفل صفحه ندارد؛ تعیین رمز جدید ممکن نیست. فقط حذف برنامه و بازیابی از فایل پشتیبان می‌ماند.")}</Notice> : null}
        <Button full size="lg" icon="fingerprint" loading={checking} onClick={verify}>{tr("تأیید با قفل گوشی")}</Button>
        <Button full variant="secondary" onClick={onBack}>{tr("بازگشت به وارد کردن رمز")}</Button>
      </div>
    );
  }
  return (
    <div className="space-y-4 pt-2">
      <Notice tone="info" icon="check">{tr("با قفل گوشی تأیید شد. رمز جدید را دو بار وارد کنید.")}</Notice>
      <NewPinFields value={pin} onChange={setPin} />
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <Button full size="lg" loading={saving} disabled={!pinPairOk(pin.a, pin.b)} onClick={save}>{tr("ثبت رمز جدید")}</Button>
      {!pinPairOk(pin.a, pin.b) ? <p className="text-center text-sm text-muted">{tr("دکمه وقتی فعال می‌شود که دو رمز چهار رقمی یکسان باشند.")}</p> : null}
    </div>
  );
}

/** Controlled PIN sheet. The session-level one serves the privacy eye; S23 mounts its own. */
export function PinSheet({ open, req, onClose }: { open: boolean; req: PinRequest; onClose: () => void }) {
  const { tr } = useSession();
  const [mode, setMode] = useState<Mode>("enter");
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
