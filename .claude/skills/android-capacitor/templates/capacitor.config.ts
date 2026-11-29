import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.example.product",
  appName: "اسم التطبيق",
  webDir: "out",
  android: { allowMixedContent: false },
  plugins: {
    SystemBars: {
      insetsHandling: "css", // injects --safe-area-inset-* (works on old Android WebViews too)
      initialViewportFitValueHint: "cover",
      style: "LIGHT", // dark icons on the light app background
    },
  },
};

export default config;
