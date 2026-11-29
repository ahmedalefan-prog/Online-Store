# ADR-006 — Invoice output: PDF via offscreen WebView printing

Status: Proposed · Date: 2026-11-29

## Context
FR-49: Persian A5 invoice, all digits Persian, correct RTL, **text selectable**, never shows cost or profit. FR-50: shared through the share sheet and savable. NFR-08: ≤ 3 s, ≤ 500 KB, fonts embedded. The same pipeline serves close-the-day and report PDFs (FR-48) and the label PDF sheet (FR-53). Works offline on Android 10+. The prototype renders the invoice DOM to PNG with `html-to-image` (`app/lib/native/share.ts`); the `android-capacitor` skill notes that Persian PDFs need a PDF engine with Arabic-script shaping.

## Options considered
| Option | Shaping | Selectable text | Size | Effort / risk |
|---|---|---|---|---|
| A. PNG of the invoice (prototype) | Correct (drawn by the WebView) | No; not a PDF | 2× A5 PNG ≈ 300–800 KB (UNVERIFIED) | Done; fails FR-49 (PDF, selectable) |
| B. Image embedded in a PDF (render to JPEG, wrap in a PDF in JS) | Correct | No | ≈ 150–300 KB per page at 150–200 dpi JPEG (UNVERIFIED) | Low; fails "text selectable". The common JS writer pdf-lib is archived (June 2025) and has an open bug where Arabic letters come out detached ([pdf-lib issue #10](https://github.com/pdfme/pdf-lib/issues/10)) |
| C. JS PDF library with a shaping add-on (pdfmake-rtl, bidi-shaper adapters for jsPDF/PDFKit) | Depends on the add-on; Persian-specific letters and ZWNJ coverage UNVERIFIED | Yes | Small | Young packages (bidi-shaper 0.1.x per [unpkg](https://unpkg.com/bidi-shaper@0.1.2/README.md)); a second layout of the invoice in PDF primitives |
| D. Native `android.graphics.pdf.PdfDocument` + `StaticLayout` in Kotlin | Correct (Android text stack) | Expected yes (vector text; UNVERIFIED) | Small | Public API ([PdfDocument](https://developer.android.com/reference/android/graphics/pdf/PdfDocument)); but the whole invoice layout is written a second time in Kotlin, diverging from the HTML preview |
| **E. Offscreen Android WebView prints the invoice HTML to a PDF file** | Correct (Chromium, same engine as the preview) | Yes (Chromium PDF output keeps text with embedded font subsets) | Small (vector + font subset; estimate 60–200 KB) | One HTML layout for preview and PDF. Uses `WebView.createPrintDocumentAdapter` ([Android: printing HTML](https://developer.android.com/training/printing/html-docs)) driven without the print dialog by calling the adapter's `onLayout/onWrite` directly; the callback classes can only be constructed from a class placed in package `android.print` ([community gist](https://Gist.github.com/brettwold/838c092329c486b6112c8ebe94c8007e)) |

## Decision
**E**, with **A** as the automatic fallback.

- `app/lib/render/invoice-html.ts` produces a self-contained HTML string from an `InvoiceView` (React `renderToStaticMarkup` of the same component used by S07, `@page { size: A5 portrait; margin: 10mm }`, logo as data URL, Vazirmatn referenced from the bundled web assets). The `InvoiceView` type has no cost/profit fields at all (FR-49, SEC-03).
- `PdfRenderPlugin.render({ html, fileName })` (Kotlin, ~120 lines): creates an offscreen `WebView`, `loadDataWithBaseURL("file:///android_asset/public/", html, …)` so bundled fonts load offline, waits for `onPageFinished` plus a font-ready signal from the page (`document.fonts.ready` → JS interface) because the Android guide warns output may be blank if printing starts before loading finishes ([Android](https://developer.android.com/training/printing/html-docs)); then runs the print adapter with A5 media into `cacheDir/share/<fileName>.pdf` and returns the URI. A small helper class lives in package `android.print` inside the app module.
- Timeout 10 s; on any error the TS wrapper falls back to the PNG path (A) and logs to `app_log`.
- **CI check**: Playwright prints the same HTML with Chromium's `page.pdf()` (same engine family), then extracts text to assert Persian digits only, no Latin digits outside barcodes, no seeded cost/profit values, size ≤ 500 KB (ADR-009). Device output is verified on the real-device list.

## Consequences
- + One invoice layout; what the owner sees in S07 is what the customer gets.
- + Correct Persian shaping and selectable text with no PDF library in JS.
- − Relies on driving print-adapter callbacks outside the print dialog (package-private constructors): could break on a future Android/WebView. Mitigated by the PNG fallback and a device test on every release.
- − Some users of this approach report blank PDFs when printing starts early ([gist comments](https://Gist.github.com/brettwold/838c092329c486b6112c8ebe94c8007e)); the font-ready handshake addresses it.
- Persian font: Vazirmatn bundled locally (`docs/visual-direction-options.md` font note); licence (OFL, UNVERIFIED in this session) allows embedding.
