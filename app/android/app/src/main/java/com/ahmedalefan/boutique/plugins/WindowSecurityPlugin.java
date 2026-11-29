package com.ahmedalefan.boutique.plugins;

import android.os.Build;
import android.view.Window;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * ADR-008 recents/screenshot policy.
 * Android 13+ (API 33): the Recents snapshot is disabled once in MainActivity; this plugin does nothing there.
 * Android below 13: FLAG_SECURE is set while privacy mode is OFF (cost/profit visible) and cleared while it is ON.
 */
@CapacitorPlugin(name = "WindowSecurity")
public class WindowSecurityPlugin extends Plugin {

    @PluginMethod
    public void setPrivacyMode(final PluginCall call) {
        final Boolean on = call.getBoolean("on");
        if (on == null) {
            call.reject("on is required");
            return;
        }
        if (getActivity() == null) {
            call.reject("no activity");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                boolean secureFlag = false;
                if (Build.VERSION.SDK_INT < 33) {
                    Window w = getActivity().getWindow();
                    if (on) {
                        w.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    } else {
                        w.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        secureFlag = true;
                    }
                }
                JSObject ret = new JSObject();
                ret.put("secureFlag", secureFlag);
                ret.put("sdk", Build.VERSION.SDK_INT);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("setPrivacyMode failed: " + e.getMessage());
            }
        });
    }
}
