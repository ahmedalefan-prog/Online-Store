import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.ahmedalefan.boutique",
  appName: "بوتیک یاس",
  webDir: "out",
  android: { allowMixedContent: false },
  plugins: {
    CapacitorSQLite: {
      androidIsEncryption: false, // ADR-008: data at rest is not encrypted by the app
    },
    SystemBars: {
      insetsHandling: "css", // injects --safe-area-inset-* (works on old Android WebViews too)
      initialViewportFitValueHint: "cover",
      style: "DEFAULT", // icons follow light/dark; lib/theme.ts sets it explicitly when the owner overrides the theme
    },
  },
};

export default config;
