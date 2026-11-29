package com.ahmedalefan.boutique.plugins;

import android.os.Handler;
import android.os.Looper;
import android.print.PdfPrintHelper;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * ADR-006: renders HTML in an offscreen WebView and prints it to an A5 PDF in cacheDir/share/.
 * render({ html, fileName }) -> { path, uri, size }. Rejects after 10 s or on any print error; JS then falls back to PNG.
 */
@CapacitorPlugin(name = "PdfPrinter")
public class PdfPrinterPlugin extends Plugin {
    private static final long TIMEOUT_MS = 10_000;
    private static final String BASE_URL = "file:///android_asset/public/";

    private final Handler main = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void render(final PluginCall call) {
        final String html = call.getString("html");
        final String rawName = call.getString("fileName", "document");
        if (html == null || html.isEmpty()) {
            call.reject("html is required");
            return;
        }
        if (getActivity() == null) {
            call.reject("no activity");
            return;
        }
        final String name = sanitize(rawName);
        getActivity().runOnUiThread(() -> start(call, html, name));
    }

    /** Public named class so WebView's reflection can always reach the @JavascriptInterface method. */
    public static final class ReadyBridge {
        private final Runnable onReady;

        ReadyBridge(Runnable onReady) {
            this.onReady = onReady;
        }

        @JavascriptInterface
        public void ready() {
            onReady.run();
        }
    }

    private static String sanitize(String n) {
        String s = n.replaceAll("[\\\\/:*?\"<>|]+", "-").trim();
        if (s.isEmpty()) s = "document";
        if (s.toLowerCase().endsWith(".pdf")) s = s.substring(0, s.length() - 4);
        return s + ".pdf";
    }

    private void start(final PluginCall call, final String html, final String fileName) {
        final AtomicBoolean done = new AtomicBoolean(false);
        final WebView web = new WebView(getContext());
        final Runnable[] timeout = new Runnable[1];
        final AtomicBoolean started = new AtomicBoolean(false); // onPageFinished can fire more than once

        final Runnable cleanup = () -> {
            if (timeout[0] != null) main.removeCallbacks(timeout[0]);
            try {
                web.stopLoading();
                web.removeJavascriptInterface("PdfBridge");
                web.destroy();
            } catch (Exception ignored) { }
        };
        final java.util.function.Consumer<String> fail = (msg) -> {
            if (!done.compareAndSet(false, true)) return;
            cleanup.run();
            call.reject(msg);
        };

        timeout[0] = () -> fail.accept("PDF render timed out");
        main.postDelayed(timeout[0], TIMEOUT_MS);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); // needed for the fonts-ready handshake only; the HTML is our own
        s.setAllowFileAccess(true);   // bundled fonts under file:///android_asset/public/
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true); // fully offline

        final File outDir = new File(getContext().getCacheDir(), "share");
        final File outFile = new File(outDir, fileName);

        web.addJavascriptInterface(new ReadyBridge(() -> {
                main.post(() -> {
                    if (done.get() || !started.compareAndSet(false, true)) return;
                    try {
                        if (!outDir.exists() && !outDir.mkdirs()) {
                            fail.accept("cannot create output dir");
                            return;
                        }
                        PrintAttributes attrs = new PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A5)
                            .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS) // margins come from the HTML (@page)
                            .build();
                        PrintDocumentAdapter adapter = web.createPrintDocumentAdapter(fileName);
                        PdfPrintHelper.print(adapter, attrs, outFile, new PdfPrintHelper.Callback() {
                            @Override
                            public void onSuccess(File file) {
                                main.post(() -> {
                                    if (!done.compareAndSet(false, true)) return;
                                    cleanup.run();
                                    JSObject ret = new JSObject();
                                    ret.put("path", file.getAbsolutePath());
                                    ret.put("uri", "file://" + file.getAbsolutePath());
                                    ret.put("size", file.length());
                                    call.resolve(ret);
                                });
                            }

                            @Override
                            public void onError(String message) {
                                main.post(() -> fail.accept(message));
                            }
                        });
                    } catch (Throwable t) {
                        fail.accept("print failed: " + t);
                    }
                });
        }), "PdfBridge");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                // Printing before fonts finish loading can give a blank or fallback-font PDF (ADR-006).
                view.evaluateJavascript(
                    "(function(){var f=(document.fonts&&document.fonts.ready)?document.fonts.ready:Promise.resolve();"
                        + "f.then(function(){setTimeout(function(){PdfBridge.ready();},60);});})();",
                    null
                );
            }
        });
        web.loadDataWithBaseURL(BASE_URL, html, "text/html", "UTF-8", null);
    }
}
