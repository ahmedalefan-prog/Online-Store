import { isNative } from "./platform";

export type ScanErrorCode = "denied" | "unavailable";

/** Thrown by scanBarcode(). "denied": camera permission refused (offer openCameraSettings()). "unavailable": the scanner could not start. */
export class ScanError extends Error {
  code: ScanErrorCode;
  constructor(code: ScanErrorCode, message?: string) {
    super(message ?? code);
    this.name = "ScanError";
    this.code = code;
  }
}

/** Texts shown by the native scanner. The UI passes tr(...) results; English is only a last-resort default. */
export type ScanTexts = {
  rationaleTitle: string;
  rationaleBody: string;
  allow: string;
  cancel: string;
  hint: string;
  torch: string;
};

const DEFAULT_TEXTS: ScanTexts = {
  rationaleTitle: "Camera access",
  rationaleBody: "The camera is used only to read product barcodes.",
  allow: "Continue",
  cancel: "Cancel",
  hint: "Hold the barcode inside the frame",
  torch: "Torch",
};

const STYLE_ID = "native-scan-style";
const ACTIVE = "barcode-scanner-active";
const MODAL = "barcode-scanner-modal";

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement("style");
  s.id = STYLE_ID;
  // The camera is drawn behind the WebView: everything except our overlay must be invisible and transparent.
  s.textContent = `
html.${ACTIVE}, html.${ACTIVE} body { background: transparent !important; }
html.${ACTIVE} body > *:not(.${MODAL}) { visibility: hidden !important; }
.${MODAL} { position: fixed; inset: 0; z-index: 2147483000; visibility: visible; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: max(16px, var(--safe-area-inset-top, 0px)) 16px max(24px, var(--safe-area-inset-bottom, 0px)); color: #fff; font-family: inherit; }
.${MODAL}.dim { background: rgba(0,0,0,.7); justify-content: center; gap: 20px; }
.${MODAL} .box { width: 80%; max-width: 320px; height: 120px; border: 3px solid #fff; border-radius: 12px; box-shadow: 0 0 0 100vmax rgba(0,0,0,.45); position: relative; }
.${MODAL} .box::after { content: ""; position: absolute; left: 12px; right: 12px; top: 50%; height: 2px; background: #ff3b30; }
.${MODAL} .bar { width: 100%; display: flex; justify-content: space-between; gap: 12px; }
.${MODAL} button { min-height: 48px; min-width: 48px; padding: 0 20px; border: 0; border-radius: 24px; background: rgba(255,255,255,.9); color: #111; font-size: 16px; font-weight: 600; }
.${MODAL} button.on { background: #ffd60a; }
.${MODAL} p { margin: 0; text-align: center; font-size: 16px; line-height: 1.8; max-width: 320px; }
.${MODAL} h2 { margin: 0; font-size: 18px; }
`;
  document.head.appendChild(s);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Arabic/Persian rationale shown before the system permission prompt. Resolves true when the user continues. */
function askRationale(tx: ScanTexts): Promise<boolean> {
  ensureStyle();
  return new Promise((resolve) => {
    const m = el("div", `${MODAL} dim`);
    m.setAttribute("role", "dialog");
    m.append(el("h2", undefined, tx.rationaleTitle), el("p", undefined, tx.rationaleBody));
    const bar = el("div", "bar");
    const no = el("button", undefined, tx.cancel);
    const yes = el("button", undefined, tx.allow);
    const done = (v: boolean) => { m.remove(); resolve(v); };
    no.onclick = () => done(false);
    yes.onclick = () => done(true);
    bar.append(yes, no);
    m.append(bar);
    document.body.appendChild(m);
  });
}

let busy = false;

/**
 * Opens the camera and resolves with the first barcode (EAN-13, EAN-8, UPC-A, Code 128, QR), or null when the user cancels.
 * Native: bundled ML Kit model (offline, no Google Play Services). Web: not supported, callers keep their mock chips.
 * Throws ScanError("denied") when the camera permission is refused.
 */
export async function scanBarcode(texts?: Partial<ScanTexts>): Promise<string | null> {
  if (!isNative()) throw new ScanError("unavailable", "scanner is native-only");
  if (busy) return null;
  busy = true;
  const tx = { ...DEFAULT_TEXTS, ...texts };
  try {
    const { BarcodeScanner, BarcodeFormat } = await import("@capacitor-mlkit/barcode-scanning");
    let perm = (await BarcodeScanner.checkPermissions()).camera;
    if (perm !== "granted" && perm !== "limited") {
      if (perm === "denied") throw new ScanError("denied");
      if (!(await askRationale(tx))) return null;
      perm = (await BarcodeScanner.requestPermissions()).camera;
      if (perm !== "granted" && perm !== "limited") throw new ScanError("denied");
    }

    ensureStyle();
    const { App } = await import("@capacitor/app");
    return await new Promise<string | null>((resolve, reject) => {
      const modal = el("div", MODAL);
      const bar = el("div", "bar");
      const cancel = el("button", undefined, tx.cancel);
      const torch = el("button", undefined, tx.torch);
      bar.append(cancel, torch);
      const box = el("div", "box");
      box.setAttribute("aria-hidden", "true");
      modal.append(bar, box, el("p", undefined, tx.hint));
      let finished = false;
      let torchOn = false;
      let listener: { remove: () => Promise<void> } | null = null;
      let backHandle: { remove: () => Promise<void> } | null = null;

      const finish = async (value: string | null, err?: unknown) => {
        if (finished) return;
        finished = true;
        document.documentElement.classList.remove(ACTIVE);
        modal.remove();
        try { await listener?.remove(); } catch { /* ignore */ }
        try { await backHandle?.remove(); } catch { /* ignore */ }
        try { await BarcodeScanner.stopScan(); } catch { /* ignore */ }
        if (err) reject(err); else resolve(value);
      };

      cancel.onclick = () => void finish(null);
      torch.onclick = async () => {
        try { await BarcodeScanner.toggleTorch(); torchOn = !torchOn; torch.classList.toggle("on", torchOn); } catch { /* no torch */ }
      };
      document.body.appendChild(modal);
      document.documentElement.classList.add(ACTIVE);

      void (async () => {
        try {
          backHandle = await App.addListener("backButton", () => void finish(null));
          listener = await BarcodeScanner.addListener("barcodesScanned", (r) => {
            const b = r.barcodes[0];
            const v = b?.rawValue || b?.displayValue;
            if (v) void finish(v);
          });
          await BarcodeScanner.startScan({
            formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.Code128, BarcodeFormat.QrCode],
          });
        } catch (e) {
          void finish(null, new ScanError("unavailable", e instanceof Error ? e.message : String(e)));
        }
      })();
    });
  } finally {
    busy = false;
  }
}

/** Opens the Android app-settings page so the user can grant the camera permission after a denial. */
export async function openCameraSettings(): Promise<void> {
  if (!isNative()) return;
  const { BarcodeScanner } = await import("@capacitor-mlkit/barcode-scanning");
  await BarcodeScanner.openSettings();
}
