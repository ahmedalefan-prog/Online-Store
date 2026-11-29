package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

import java.io.File;

/**
 * Drives a PrintDocumentAdapter (from WebView.createPrintDocumentAdapter) straight to a PDF file, without the print dialog.
 * It lives in package android.print because LayoutResultCallback / WriteResultCallback have package-private constructors
 * (ADR-006, community technique). If a future Android blocks this, PdfPrinterPlugin rejects and JS falls back to PNG.
 */
public final class PdfPrintHelper {

    public interface Callback {
        void onSuccess(File file);
        void onError(String message);
    }

    private PdfPrintHelper() {}

    public static void print(
        final PrintDocumentAdapter adapter,
        final PrintAttributes attributes,
        final File outFile,
        final Callback callback
    ) {
        final CancellationSignal signal = new CancellationSignal();
        try {
            adapter.onStart();
            adapter.onLayout(
                null,
                attributes,
                signal,
                new PrintDocumentAdapter.LayoutResultCallback() {
                    @Override
                    public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                        ParcelFileDescriptor fd = null;
                        try {
                            fd = ParcelFileDescriptor.open(
                                outFile,
                                ParcelFileDescriptor.MODE_READ_WRITE
                                    | ParcelFileDescriptor.MODE_CREATE
                                    | ParcelFileDescriptor.MODE_TRUNCATE
                            );
                        } catch (Exception e) {
                            callback.onError("cannot open output: " + e.getMessage());
                            return;
                        }
                        final ParcelFileDescriptor out = fd;
                        adapter.onWrite(
                            new PageRange[] { PageRange.ALL_PAGES },
                            out,
                            signal,
                            new PrintDocumentAdapter.WriteResultCallback() {
                                @Override
                                public void onWriteFinished(PageRange[] pages) {
                                    try { out.close(); } catch (Exception ignored) { }
                                    try { adapter.onFinish(); } catch (Exception ignored) { }
                                    callback.onSuccess(outFile);
                                }

                                @Override
                                public void onWriteFailed(CharSequence error) {
                                    try { out.close(); } catch (Exception ignored) { }
                                    callback.onError("write failed: " + error);
                                }

                                @Override
                                public void onWriteCancelled() {
                                    try { out.close(); } catch (Exception ignored) { }
                                    callback.onError("write cancelled");
                                }
                            }
                        );
                    }

                    @Override
                    public void onLayoutFailed(CharSequence error) {
                        callback.onError("layout failed: " + error);
                    }

                    @Override
                    public void onLayoutCancelled() {
                        callback.onError("layout cancelled");
                    }
                },
                null
            );
        } catch (Throwable t) {
            callback.onError("print adapter error: " + t);
        }
    }
}
