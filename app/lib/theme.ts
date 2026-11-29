// Light / Dark / System. System follows prefers-color-scheme through CSS alone (globals.css);
// an explicit choice sets data-theme on <html>. The Android status-bar icons follow the effective scheme.
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

export type ThemeChoice = "system" | "light" | "dark";

export function applyTheme(choice: ThemeChoice): () => void {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);

  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const syncBars = () => {
    if (!Capacitor.isNativePlatform()) return;
    const dark = choice === "dark" || (choice === "system" && mq.matches);
    // DARK = light icons for a dark app background.
    void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  };
  syncBars();
  mq.addEventListener("change", syncBars);
  return () => mq.removeEventListener("change", syncBars);
}
