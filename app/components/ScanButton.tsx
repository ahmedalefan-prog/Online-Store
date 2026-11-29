"use client";
import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { openCameraSettings, scanBarcode, ScanError } from "@/lib/native/scanner";
import { isNative } from "@/lib/native/platform";
import { useSession } from "@/lib/session";
import { Sheet } from "./Sheet";
import { Button } from "./ui";

const noSubscribe = () => () => {};

/**
 * Real camera scanning (Android app only). `native` is false on web and during static export, so callers keep the mock chips there.
 * `denied` is true after the camera permission was refused; render `deniedSheet` once.
 */
export function useNativeScan(onCode: (code: string) => void) {
  const { tr } = useSession();
  const native = useSyncExternalStore(noSubscribe, isNative, () => false); // false on the server and during hydration
  const [denied, setDenied] = useState(false);
  const scan = useCallback(async () => {
    try {
      const code = await scanBarcode({
        rationaleTitle: tr("دسترسی به دوربین"),
        rationaleBody: tr("دوربین فقط برای خواندن بارکد کالا استفاده می‌شود. هیچ عکسی ذخیره یا ارسال نمی‌شود."),
        allow: tr("ادامه"),
        cancel: tr("انصراف"),
        hint: tr("بارکد را داخل کادر بگیرید"),
        torch: tr("چراغ‌قوه"),
      });
      if (code) onCode(code);
    } catch (e) {
      if (e instanceof ScanError && e.code === "denied") setDenied(true);
      else setDenied(false);
    }
  }, [onCode, tr]);
  const deniedSheet: ReactNode = (
    <Sheet open={denied} onClose={() => setDenied(false)} title={tr("دسترسی به دوربین داده نشد")}
      footer={<Button full size="lg" icon="camera" onClick={() => { setDenied(false); void openCameraSettings(); }}>{tr("باز کردن تنظیمات")}</Button>}>
      <p className="pt-2">{tr("برای اسکن بارکد، در تنظیمات گوشی دسترسی دوربین را برای این برنامه روشن کنید.")}</p>
    </Sheet>
  );
  return { native, scan, deniedSheet };
}

/** Small "scan" button for forms. Renders nothing on web. */
export function ScanButton({ onCode, label, variant = "secondary" }: { onCode: (code: string) => void; label?: string; variant?: "secondary" | "primary" }) {
  const { tr } = useSession();
  const { native, scan, deniedSheet } = useNativeScan(onCode);
  if (!native) return null;
  return (
    <>
      <Button size="sm" variant={variant} icon="barcode" onClick={() => void scan()}>{label ?? tr("اسکن")}</Button>
      {deniedSheet}
    </>
  );
}
