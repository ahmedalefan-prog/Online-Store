import { Capacitor } from "@capacitor/core";

/** True inside the Android app, false in the browser and during static export. Safe to call anywhere on the client. */
export const isNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};
