"use client";
import { useState } from "react";
import { SCAN_CHIPS } from "@/lib/fixtures/shop";
import { Icon } from "./Icon";
import { Button, Chip } from "./ui";
import { useSession } from "@/lib/session";

/** Mock scanner: the camera is never opened. Chips "scan" fixture barcodes. */
export function Scanner({ onScan, onManual, denied, onAllow, compact }: { onScan: (code: string) => void; onManual: () => void; denied?: boolean; onAllow?: () => void; compact?: boolean }) {
  const { tr } = useSession();
  const [torch, setTorch] = useState(false);
  if (denied) {
    return (
      <div className="space-y-3 rounded-xl border border-line bg-panel p-4">
        <div className="flex items-start gap-2"><Icon name="camera" className="mt-1 text-muted" /><p className="font-bold">{tr("برای اسکن، دسترسی دوربین لازم است")}</p></div>
        <p className="text-sm text-muted">{tr("بدون دسترسی دوربین، کالا را با جستجو اضافه کنید. دوربین در نسخهٔ آزمایشی شبیه‌سازی شده است.")}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onAllow} icon="camera">{tr("اجازهٔ دوربین")}</Button>
          <Button variant="secondary" onClick={onManual} icon="search">{tr("جستجوی دستی")}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="rounded-xl bg-[#1b1b1d] p-2 text-white">
        <div className="flex items-center justify-between">
          <button type="button" aria-pressed={torch} aria-label={tr("چراغ‌قوه")} onClick={() => setTorch(!torch)} className={`flex size-11 items-center justify-center rounded-full ${torch ? "bg-white text-ink" : "bg-white/15 text-white"} active:bg-white/30`}><Icon name="torch" size={20} /></button>
          <button type="button" onClick={onManual} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-white/15 px-4 text-sm font-bold text-white active:bg-white/30"><Icon name="search" size={18} />{tr("جستجوی دستی")}</button>
        </div>
        <div className="flex flex-col items-center pb-2">
          <div className={`relative w-56 rounded-lg border-2 border-white/80 ${compact ? "h-14" : "h-20"}`} aria-hidden="true"><span className="absolute inset-x-3 top-1/2 h-0.5 bg-white/70" /></div>
          <p className="mt-2 text-sm font-medium">{tr("بارکد را داخل کادر بگیرید")}</p>
          <p className="text-[11px] text-white/70">{tr("دوربین در نسخهٔ آزمایشی شبیه‌سازی شده")}</p>
        </div>
      </div>
      <div role="group" aria-label={tr("شبیه‌سازی اسکن")}>
        <p className="mb-1 text-xs font-bold text-muted">{tr("شبیه‌سازی اسکن")}</p>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {SCAN_CHIPS.map((c) => <Chip key={c.code} icon="barcode" onClick={() => onScan(c.code)}>{c.label}</Chip>)}
        </div>
      </div>
    </div>
  );
}
