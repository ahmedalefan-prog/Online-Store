package com.ahmedalefan.boutique;

import android.os.Build;
import android.os.Bundle;

import com.ahmedalefan.boutique.plugins.FilePickerPlugin;
import com.ahmedalefan.boutique.plugins.PdfPrinterPlugin;
import com.ahmedalefan.boutique.plugins.WindowSecurityPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // In-house plugins must be registered before super.onCreate() builds the bridge.
        registerPlugin(WindowSecurityPlugin.class);
        registerPlugin(PdfPrinterPlugin.class);
        registerPlugin(FilePickerPlugin.class);
        super.onCreate(savedInstanceState);

        // ADR-008 option C: Android 13+ never takes a Recents (app switcher) snapshot of the app.
        // Screenshots and screen recording by the owner stay allowed. On Android 10-12 the equivalent is
        // FLAG_SECURE while privacy mode is off, driven from JS by WindowSecurityPlugin.setPrivacyMode().
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
        }
    }
}
