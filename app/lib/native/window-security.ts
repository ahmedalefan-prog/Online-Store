import { registerPlugin } from "@capacitor/core";
import { isNative } from "./platform";

type WindowSecurityPlugin = {
  setPrivacyMode(opts: { on: boolean }): Promise<{ secureFlag: boolean; sdk: number }>;
};
const WindowSecurity = registerPlugin<WindowSecurityPlugin>("WindowSecurity");

/**
 * ADR-008. Call whenever privacy mode changes (and once at start with true).
 * Android 13+: no effect (Recents snapshot is always disabled natively). Android 10-12: FLAG_SECURE is set while privacy is OFF.
 * Resolves with whether FLAG_SECURE is now set; resolves false and never throws on web or on plugin errors.
 */
export async function setPrivacyMode(on: boolean): Promise<boolean> {
  if (!isNative()) return false;
  try {
    return (await WindowSecurity.setPrivacyMode({ on })).secureFlag;
  } catch {
    return false;
  }
}
