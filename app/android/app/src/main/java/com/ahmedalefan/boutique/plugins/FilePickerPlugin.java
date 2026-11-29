package com.ahmedalefan.boutique.plugins;

import android.content.Intent;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.database.Cursor;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Storage Access Framework picker (ACTION_OPEN_DOCUMENT): no storage permission needed.
 * pick() copies the chosen document into cacheDir/restore-staging/picked.bin and returns { cancelled:false, path, uri, name, size },
 * or { cancelled:true }. clear() deletes the staging directory.
 */
@CapacitorPlugin(name = "FilePicker")
public class FilePickerPlugin extends Plugin {

    private File stagingDir() {
        return new File(getContext().getCacheDir(), "restore-staging");
    }

    @PluginMethod
    public void pick(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*"); // backups may arrive as application/zip or application/octet-stream depending on the sender
        startActivityForResult(call, intent, "onPicked");
    }

    @ActivityCallback
    private void onPicked(final PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != android.app.Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        final Uri uri = data.getData();
        // Copy off the main thread: backups can be large.
        getBridge().execute(() -> {
            try {
                File dir = stagingDir();
                deleteRecursive(dir);
                if (!dir.mkdirs() && !dir.isDirectory()) {
                    call.reject("cannot create staging dir");
                    return;
                }
                File out = new File(dir, "picked.bin");
                long total = 0;
                try (InputStream in = getContext().getContentResolver().openInputStream(uri);
                     OutputStream os = new FileOutputStream(out)) {
                    if (in == null) {
                        call.reject("cannot open the selected file");
                        return;
                    }
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n);
                        total += n;
                    }
                }
                JSObject ret = new JSObject();
                ret.put("cancelled", false);
                ret.put("path", out.getAbsolutePath());
                ret.put("uri", "file://" + out.getAbsolutePath());
                ret.put("name", displayName(uri));
                ret.put("size", total);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("pick failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void clear(PluginCall call) {
        deleteRecursive(stagingDir());
        call.resolve();
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) return n;
            }
        } catch (Exception ignored) { }
        return "backup";
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteRecursive(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
