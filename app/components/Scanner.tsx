"use client";
import { useState } from "react";
import { useQuery } from "@/lib/data/provider";
import { Icon } from "./Icon";
import { Button, Chip } from "./ui";
import { useSession } from "@/lib/session";
import { useNativeScan } from "./ScanButton";

/** Android app: opens the real camera (lib/native/scanner.ts). Web: mock scanner, the camera is never opened and chips "scan" fixture barcodes. */
export function Scanner({ onScan, onManual, denied, onAllow, compact }: { onScan: (code: string) => void; onManual: () => void; denied?: boolean; onAllow?: () => void; compact?: boolean }) {
  const { tr } = useSession();
  const [torch, setTorch] = useState(false);
  const { native, scan, deniedSheet } = useNativeScan(onScan);
  // Web preview only: "scan" chips are real barcodes of the first products in the database (plus one unknown code).
  const chips = useQuery(async (r) => {
    if (native) return [];
    const out: { code: string; label: string }[] = [];
    for (const it of await r.catalog.listProducts({ limit: 4 })) {
      const v = (await r.catalog.getProduct(it.id))?.variants[0];
      if (v) out.push({ code: v.barcode, label: `${it.name} ${v.size}` });
    }
    return [...out, { code: "2000000099999", label: tr("بارکد ناشناخته") }];
  }, [native]);
  if (native) {
    return (
      <div className="space-y-2">
        <div className="flex flex-col items-center gap-3 rounded-xl bg-[#1b1b1d] p-4 text-white">
          <Icon name="barcode" size={32} />
          <Button full size={compact ? "md" : "lg"} icon="camera" onClick={() => void scan()}>{tr("اسکن با دوربین")}</Button>
          <button type="button" onClick={onManual} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-white/15 px-4 text-sm font-semibold text-white active:bg-white/30"><Icon name="search" size={18} />{tr("جستجوی دستی")}</button>
        </div>
        {deniedSheet}
      </div>
    );
  }
  if (denied) {
    return (
      <div className="space-y-3 card p-4">
        <div className="flex items-start gap-2"><Icon name="camera" className="mt-1 text-muted" /><p className="font-semibold">{tr("برای اسکن، دسترسی دوربین لازم است")}</p></div>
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
          <button type="button" onClick={onManual} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-white/15 px-4 text-sm font-semibold text-white active:bg-white/30"><Icon name="search" size={18} />{tr("جستجوی دستی")}</button>
        </div>
        <div className="flex flex-col items-center pb-2">
          <div className={`relative w-56 rounded-lg border-2 border-white/80 ${compact ? "h-14" : "h-20"}`} aria-hidden="true"><span className="absolute inset-x-3 top-1/2 h-0.5 bg-white/70" /></div>
          <p className="mt-2 text-sm font-normal">{tr("بارکد را داخل کادر بگیرید")}</p>
          <p className="text-xs text-white/70">{tr("دوربین در نسخهٔ آزمایشی شبیه‌سازی شده")}</p>
        </div>
      </div>
      <div role="group" aria-label={tr("شبیه‌سازی اسکن")}>
        <p className="mb-1 text-xs font-semibold text-muted">{tr("شبیه‌سازی اسکن")}</p>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {(chips.data ?? []).map((c) => <Chip key={c.code} icon="barcode" onClick={() => onScan(c.code)}>{c.label}</Chip>)}
        </div>
      </div>
    </div>
  );
}
