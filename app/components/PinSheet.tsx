"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SHOP } from "@/lib/fixtures/shop";
import { toLatinDigits } from "@/lib/format";
import { useSession, type PinRequest } from "@/lib/session";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Button } from "./ui";

function PinBody({ req, onClose }: { req: PinRequest; onClose: () => void }) {
  const { fmt } = useSession();
  const sp = useSearchParams();
  const initial = sp.get("state");
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(initial === "wrong");
  const [left, setLeft] = useState(4);
  const [lock, setLock] = useState(initial === "locked" ? 30 : 0);
  const [forgot, setForgot] = useState(false);
  const locked = lock > 0;

  useEffect(() => {
    if (lock <= 0) return;
    const id = setInterval(() => setLock((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lock]);

  function submit(v: string) {
    if (toLatinDigits(v) === SHOP.pin) {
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
        {locked ? `${fmt.id(lock)} ثانیه صبر کنید` : wrong ? `رمز اشتباه است · ${fmt.id(left)} تلاش باقی مانده` : " "}
      </p>
      <div className="mx-auto grid max-w-64 grid-cols-3 gap-2" dir="ltr">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" disabled={locked} onClick={() => press(d)} className="min-h-14 rounded-xl border border-line bg-panel text-xl font-bold hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface">
            {fmt.digits(d)}
          </button>
        ))}
        <span />
        <button type="button" disabled={locked} onClick={() => press("0")} className="min-h-14 rounded-xl border border-line bg-panel text-xl font-bold hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface">{fmt.digits("0")}</button>
        <button type="button" aria-label="پاک کردن یک رقم" disabled={locked || value.length === 0} onClick={() => setValue((v) => v.slice(0, -1))} className="flex min-h-14 items-center justify-center rounded-xl border border-line bg-panel hover:bg-soft active:bg-line disabled:text-muted disabled:bg-surface"><Icon name="x" /></button>
      </div>
      <Button full size="lg" disabled={locked || value.length < 4} onClick={() => submit(value)}>{req.action}</Button>
      <div className="text-center">
        <button type="button" onClick={() => setForgot((f) => !f)} className="min-h-11 px-3 text-sm font-semibold text-accent underline">رمز را فراموش کرده‌اید؟</button>
        {forgot ? <p className="text-sm text-muted">با قفل صفحهٔ گوشی تأیید می‌شود (در نسخهٔ نهایی).</p> : null}
      </div>
    </div>
  );
}

/** Controlled PIN sheet. The session-level one serves the privacy eye; S23 mounts its own. */
export function PinSheet({ open, req, onClose }: { open: boolean; req: PinRequest; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={() => { onClose(); req.onCancel?.(); }} title="رمز حریم خصوصی را وارد کنید">
      {open ? <PinBody req={req} onClose={onClose} /> : null}
    </Sheet>
  );
}

export function GlobalPin() {
  const { pin, closePin } = useSession();
  if (!pin) return null;
  return <PinSheet open req={pin} onClose={closePin} />;
}
