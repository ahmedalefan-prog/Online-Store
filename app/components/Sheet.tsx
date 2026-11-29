"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useSession } from "@/lib/session";
import { IconButton } from "./ui";

/** Bottom sheet over the current screen. Closes with the backdrop, the close button or Escape. */
export function Sheet({ open, onClose, title, children, footer, tone }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; tone?: "default" | "danger" }) {
  const { t } = useSession();
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label={t("c.close")} tabIndex={-1} className="absolute inset-0 bg-[var(--scrim)]" onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className="relative flex max-h-[88dvh] w-full max-w-lg flex-col glass-strong rounded-t-sheet outline-none">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-muted/40" aria-hidden="true" />
        <div className="flex items-center justify-between gap-2 ps-4 pe-2 pt-1">
          <h2 id={id} className={`text-base font-semibold ${tone === "danger" ? "text-danger" : ""}`}>{title}</h2>
          <IconButton icon="x" label={t("c.close")} onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-4 pb-3">{children}</div>
        {footer ? <div className="border-t border-line px-4 pt-3 pb-safe">{footer}</div> : <div className="pb-inset h-4" />}
      </div>
    </div>
  );
}
