# ADR-007 — Label printing over Bluetooth Classic SPP with TSPL bitmaps

Status: Proposed · Date: 2026-11-29 · Depends on the bench test in `hardware/label-printer.md` §3

## Context
Settled: printer **Xprinter XP-365B, USB + Bluetooth version**; bench test on arrival before printer code is final (`PROJECT_STATE.md`). Labels 40 × 30 mm with Persian text, Persian-digit price and a Code 128 barcode with Latin digits (FR-51); N copies with progress and resume (FR-52); PDF sheet fallback (FR-53); reconnect without re-pairing (HW-02); 20 labels ≤ 60 s (NFR-09). Details of the printer and the TSPL job are in `hardware/label-printer.md` §5 (TSPL manual references there).

## Options considered
| Option | For | Against |
|---|---|---|
| A. Web Bluetooth | No native code | Classic SPP is not reachable from Web Bluetooth (BLE GATT only); uneven Android support (`PROJECT_STATE.md` risks) |
| B. `@capacitor-community/bluetooth-le` | Maintained | **BLE only**; will not see an SPP-only printer (`hardware/label-printer.md` §5.2) |
| C. Community SPP plugin (e.g. `@kduma-autoid/capacitor-bluetooth-printer`) | Ready-made | `print({ data })` takes a string, unsafe for binary bitmap bytes; thinly maintained (`hardware/label-printer.md` §5.2) |
| D. Printer's own fonts for text | Small jobs | Printer fonts lack Persian shaping |
| **E. In-house Kotlin SPP plugin + 1-bit bitmap rendered in the WebView + TSPL `BITMAP`** | Binary-safe, small (~150 lines), full control of reconnect and chunking; Persian shaped by the WebView canvas; same bitmap feeds the PDF sheet | We own the code; depends on bench results |

## Decision
**E.**

**Rendering (TypeScript, `app/lib/render/label.ts`)**
- `OffscreenCanvas`/canvas at exactly **320 × 240 px** (203 dpi, 8 dots/mm). No scaling afterwards.
- Text with bundled Vazirmatn; price with Persian digits in the display currency; size/colour; shop name. Barcode Code 128 drawn with integer **2-dot** modules; Latin digits under it.
- Threshold luminance < 128 → black; no dithering. Pack to 40 bytes/row × 240 rows = 9,600 bytes. **Polarity is one constant** (`BIT_ONE_IS_WHITE`), set by the bench test.
- X/Y offset (dots) and density from settings, for the 76 mm head (`label-printer.md` pitfall 2, 6).
- `render/tspl.ts` builds `SIZE 40 mm,30 mm` / `GAP g mm,0` / `DIRECTION 1,0` / `DENSITY d` / `CLS` / `BITMAP x,y,40,240,0,<raw>` / `PRINT 1,n` with CR LF. Unit-tested with golden bytes.

**Transport (Kotlin `LabelPrinterPlugin`, TS wrapper `app/lib/native/printer.ts`)**
- Methods: `listBonded()`, `connect({ mac, timeoutMs })`, `write({ base64 })` (decoded and written in chunks on a background thread; chunk size tuned on the bench, start 2 KB), `disconnect()`, events `state` (connected / disconnected / error).
- Connect with `createRfcommSocketToServiceRecord(00001101-0000-1000-8000-00805F9B34FB)` to the stored bonded MAC, no discovery (HW-02). Pairing itself happens in Android Bluetooth settings, opened from S31.
- Connection per print run; disconnect at the end (screen-off disconnect pitfall).
- Jobs: identical copies → one bitmap, `PRINT 1,5` jobs; different labels → one job per label. Progress and resume count completed jobs (FR-52).
- Kotlin source in `app/android/app/src/main/java/<appId path>/plugins/`; registered in `MainActivity`. Only the TypeScript wrapper lives in `app/lib/native/` (rule for every in-house plugin: `LabelPrinterPlugin`, `PdfRenderPlugin`, `BackupArchivePlugin`; `hardware/label-printer.md` §5.2 corrected 2026-11-29).

**Permissions** ([Android Bluetooth permissions](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions))
- Android 12+: `BLUETOOTH_CONNECT` (runtime, "Nearby devices" prompt) — enough for bonded devices. No `BLUETOOTH_SCAN` (we do not discover).
- Android 10–11: `BLUETOOTH` and `BLUETOOTH_ADMIN` with `maxSdkVersion="30"`. No location permission (only needed when scanning).
- Rationale text in Persian/Arabic before the prompt, at the first print, not at install.

**Bench test gate** (before `printer.ts` is marked done): the five checks in `hardware/label-printer.md` §3 plus NFR-04 scan rate on printed labels, NFR-09 timing, and polarity/offset values recorded in that file. If the unit is BLE-only, switch the transport to option B behind the same `LabelPrinter` interface (ADR amendment).

## Consequences
- + Binary-safe printing with Persian text independent of printer fonts; PDF sheet and printer output are identical.
- + Driver interface allows ZPL/ESC-POS back ends later.
- − Own Kotlin code to maintain; cannot be tested in CI beyond compilation — bytes are tested in TS, transport on the device.
- − Unknowns until the bench test (Classic vs BLE, polarity, offset, throughput).
