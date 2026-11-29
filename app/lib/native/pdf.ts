import { registerPlugin } from "@capacitor/core";
import { isNative } from "./platform";

type PdfPrinterPlugin = {
  render(opts: { html: string; fileName: string }): Promise<{ path: string; uri: string; size: number }>;
};
const PdfPrinter = registerPlugin<PdfPrinterPlugin>("PdfPrinter");

export type PdfFile = {
  /** Absolute path in the app cache, e.g. /data/user/0/<appId>/cache/share/invoice-12.pdf */
  path: string;
  /** file:// URI, accepted by Share.share({ files: [uri] }) */
  uri: string;
  size: number;
};

/** Thrown when native PDF printing is unavailable or failed; callers fall back to PNG (ADR-006). */
export class PdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfError";
  }
}

/**
 * Renders self-contained HTML (use @page { size: A5 portrait; margin: 10mm }) to an A5 PDF in the app cache.
 * Native only; throws PdfError on web, on timeout (10 s) or on any native failure.
 */
export async function htmlToPdf(html: string, fileName: string): Promise<PdfFile> {
  if (!isNative()) throw new PdfError("PDF printing is native-only");
  try {
    return await PdfPrinter.render({ html, fileName });
  } catch (e) {
    throw new PdfError(e instanceof Error ? e.message : String(e));
  }
}

export type SharePdfOptions = {
  title?: string;
  /** Elements to render to PNG when the PDF path throws (the existing html-to-image path). */
  fallbackElements?: () => HTMLElement[];
};

/**
 * Makes the PDF and opens the share sheet. On PdfError and when fallbackElements is given, shares PNG file(s) instead.
 * Returns which format was shared, or null when the user dismissed the sheet (or no fallback was possible).
 */
export async function sharePdf(html: string, fileName: string, opts: SharePdfOptions = {}): Promise<"pdf" | "png" | null> {
  const { shareFiles, elementsToPng } = await import("./share");
  try {
    const pdf = await htmlToPdf(html, fileName);
    const { Share } = await import("@capacitor/share");
    try {
      await Share.share({ files: [pdf.uri], title: opts.title, dialogTitle: opts.title });
      return "pdf";
    } catch {
      return null; // dismissed
    }
  } catch (e) {
    if (!(e instanceof PdfError) || !opts.fallbackElements) throw e;
    const pngs = await elementsToPng(opts.fallbackElements());
    const base = fileName.replace(/\.pdf$/i, "");
    const ok = await shareFiles(
      pngs.map((content, i) => ({ name: `${base}${pngs.length > 1 ? `-${i + 1}` : ""}.png`, content, mime: "image/png", base64: true })),
      opts.title,
    );
    return ok ? "png" : null;
  }
}
