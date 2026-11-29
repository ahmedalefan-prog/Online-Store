"use client";
// S34 App-open lock (mock): the real app asks the phone for fingerprint or screen lock; here one tap continues.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Button, Notice } from "@/components/ui";
import { useQ, useSession } from "@/lib/session";

export function LockScreen() {
  const { tr, settings, setAppUnlocked } = useSession();
  const router = useRouter();
  const q = useQ();
  const failed = q.get("state") === "failed";
  const [checking, setChecking] = useState(false);

  function unlock() {
    setChecking(true);
    setTimeout(() => {
      setAppUnlocked(true);
      router.replace("/");
    }, 350);
  }

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-var(--banner-h))] w-full max-w-lg flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <span className="flex size-20 items-center justify-center rounded-full border border-line bg-panel text-2xl font-semibold text-ink" aria-hidden="true">ی</span>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{settings.shopName}</h1>
        <p className="flex items-center justify-center gap-2 text-muted"><Icon name="lock" size={18} />{tr("برنامه قفل است")}</p>
      </div>
      {failed ? <div className="w-full"><Notice tone="danger">{tr("تأیید انجام نشد. دوباره تلاش کنید.")}</Notice></div> : null}
      <div className="w-full space-y-3">
        <Button full size="lg" icon="fingerprint" loading={checking} onClick={unlock}>{tr("ورود با اثر انگشت یا قفل گوشی")}</Button>
        <p className="text-sm text-muted">{tr("برای ورود از همان اثر انگشت یا الگوی باز کردن گوشی استفاده می‌شود. این قفل جدا از رمز حریم خصوصی است.")}</p>
      </div>
    </main>
  );
}
