"use client";
// Screens that show purchase prices (S23, S24) ask for the privacy PIN first. Cancelling goes back.
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";
import { PinSheet } from "./PinSheet";
import { Screen, WorkHeader } from "./Shell";
import { Button } from "./ui";

export function PrivacyGate({ title, closeHref, reason, action, children }: { title: string; closeHref: string; reason: string; action: string; children: ReactNode }) {
  const { tr, privacy } = useSession();
  const [unlocked, setUnlocked] = useState(false);
  const router = useRouter();
  if (privacy && !unlocked) {
    return (
      <Screen header={<WorkHeader title={title} closeHref={closeHref} />}>
        <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-soft text-muted"><Icon name="lock" size={28} /></span>
          <p className="text-base font-semibold">{reason}</p>
          <Button variant="secondary" href={closeHref}>{tr("بازگشت")}</Button>
        </div>
        <PinSheet open req={{ reason, action, onSuccess: () => setUnlocked(true), onCancel: () => (window.history.length > 1 ? router.back() : router.push(closeHref)) }} onClose={() => {}} />
      </Screen>
    );
  }
  return <>{children}</>;
}
