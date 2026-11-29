"use client";
// S34 App-open lock: the phone's BiometricPrompt (fingerprint, face or the phone's PIN/pattern); without a phone lock (or in the browser
// preview) the privacy PIN opens the app instead (ADR-008). Cancelling leaves this screen with an Unlock button, never data.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { PinSheet } from "@/components/PinSheet";
import { Button, Notice } from "@/components/ui";
import { authenticateOwner, type AuthResult } from "@/lib/native/biometric";
import { useSession } from "@/lib/session";

export function LockScreen() {
  const { tr, settings, setAppUnlocked } = useSession();
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const started = useRef(false);

  const unlock = () => { setAppUnlocked(true); router.replace("/"); };

  async function ask() {
    setChecking(true);
    const r = await authenticateOwner({ title: settings.shopName || tr("برنامه قفل است"), reason: tr("برای ورود به برنامه تأیید کنید"), cancel: tr("انصراف") });
    setChecking(false);
    setResult(r);
    if (r === "ok") unlock();
    else if (r === "no-device-lock") setPinOpen(true);
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const failed = result === "failed" || result === "lockout" || result === "error";
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-var(--banner-h))] w-full max-w-lg flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <span className="flex size-20 items-center justify-center rounded-full border border-line bg-panel text-2xl font-semibold text-ink" aria-hidden="true">{(settings.shopName || "ی").trim().charAt(0)}</span>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{settings.shopName}</h1>
        <p className="flex items-center justify-center gap-2 text-muted"><Icon name="lock" size={18} />{tr("برنامه قفل است")}</p>
      </div>
      {failed ? <div className="w-full"><Notice tone="danger">{tr("تأیید انجام نشد. دوباره تلاش کنید.")}</Notice></div> : null}
      <div className="w-full space-y-3">
        <Button full size="lg" icon="fingerprint" loading={checking} onClick={() => void ask()}>{tr("ورود با اثر انگشت یا قفل گوشی")}</Button>
        {result === "no-device-lock" ? <Button full variant="secondary" onClick={() => setPinOpen(true)}>{tr("ورود با رمز حریم خصوصی")}</Button> : null}
        <p className="text-sm text-muted">{result === "no-device-lock" ? tr("این گوشی قفل صفحه ندارد؛ با رمز حریم خصوصی وارد شوید. بهتر است برای گوشی قفل صفحه بگذارید.") : tr("برای ورود از همان اثر انگشت یا الگوی باز کردن گوشی استفاده می‌شود. این قفل جدا از رمز حریم خصوصی است.")}</p>
      </div>
      <PinSheet open={pinOpen} req={{ reason: tr("برای ورود به برنامه رمز حریم خصوصی را وارد کنید"), action: tr("ورود"), onSuccess: unlock }} onClose={() => setPinOpen(false)} />
    </main>
  );
}
