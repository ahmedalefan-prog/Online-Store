"use client";
// Session: language, digits, currency, privacy, toast and the PIN request. Everything resets on reload (prototype).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { APP_LOCALE, DEFAULT_DIGITS, MONEY_UNITS, type LocaleConfig, type UiLang } from "./format";
import { makeFmt, type Fmt } from "./fmt";
import { translate, translateFa, type T, type Tr } from "./i18n";
import { SHOP } from "./fixtures/shop";
import { applyTheme } from "./theme";

export type PinRequest = { reason: string; action: string; onSuccess?: () => void; onCancel?: () => void };
export type Settings = {
  /** Minutes in the background before privacy turns back on; null = only when the app restarts. */
  lockMinutes: number | null;
  /** App-open lock with the phone's screen lock or fingerprint. */
  appLock: boolean;
  /** Colour scheme: follow the phone (default), or force light or dark. */
  theme: "system" | "light" | "dark";
  pin: string;
  interval: "weekly" | "monthly";
  printer: string | null;
  lowDefault: number;
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  shopFooter: string;
};
export type ToastMsg = { id: number; message: string; tone?: "ok" | "warn" };

type Session = {
  lang: UiLang;
  setLang: (l: UiLang) => void;
  digitsMode: "local" | "latin";
  setDigitsMode: (m: "local" | "latin") => void;
  currency: "toman" | "rial";
  setCurrency: (c: "toman" | "rial") => void;
  privacy: boolean;
  setPrivacy: (v: boolean) => void;
  t: T;
  /** Persian source text in, text in the current UI language out (Arabic dictionary in lib/i18n.ts). */
  tr: Tr;
  fmt: Fmt;
  /** Persian digits and Persian text always: invoices and labels (docs/screens.md section 0). */
  invFmt: Fmt;
  toast: (message: string, tone?: "ok" | "warn") => void;
  toastMsg: ToastMsg | null;
  pin: PinRequest | null;
  requestPin: (r: PinRequest) => void;
  closePin: () => void;
  /** Turn privacy off through the PIN sheet, or just on with one tap. */
  togglePrivacy: () => void;
  settings: Settings;
  /** App-open lock: false until the owner passes the lock screen (or `?lock=off` / no lock configured). */
  appUnlocked: boolean;
  setAppUnlocked: (v: boolean) => void;
  setSettings: (p: Partial<Session["settings"]>) => void;
  demoOpen: boolean;
  setDemoOpen: (v: boolean) => void;
  /** Cleared when data is reset from the demo panel. */
  resetKey: number;
  bumpReset: () => void;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const [lang, setLangState] = useState<UiLang>(() => (sp.get("lang") === "ar" ? "ar" : "fa"));
  const [digitsMode, setDigitsMode] = useState<"local" | "latin">(() => (sp.get("state") === "rial-latin" ? "latin" : "local"));
  const [currency, setCurrency] = useState<"toman" | "rial">(() => (sp.get("state") === "rial-latin" ? "rial" : "toman"));
  const [privacy, setPrivacyState] = useState<boolean>(() => !(sp.get("privacy") === "off" || (sp.get("sheet") === "pin" && sp.get("state") === "success")));
  const [toastMsg, setToastMsg] = useState<ToastMsg | null>(() =>
    sp.get("sheet") === "pin" && sp.get("state") === "success"
      ? { id: 1, message: "حریم خصوصی خاموش شد، با یک ضربه دوباره روشن می‌شود", tone: "ok" }
      : null,
  );
  const [pin, setPin] = useState<PinRequest | null>(() =>
    sp.get("sheet") === "pin" && sp.get("state") !== "success" && !pathname.startsWith("/purchases")
      ? { reason: "برای دیدن بهای تمام‌شده و سود", action: "نمایش اطلاعات مالی" }
      : null,
  );
  const [demoOpen, setDemoOpen] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [appUnlocked, setAppUnlocked] = useState<boolean>(() => sp.get("lock") === "off");
  const [settings, setSettingsState] = useState<Settings>({
    lockMinutes: sp.get("state") === "auto-lock-custom" ? 45 : sp.get("state") === "auto-lock-restart" ? null : 5, appLock: true, theme: sp.get("theme") === "dark" ? "dark" : sp.get("theme") === "light" ? "light" : "system", pin: SHOP.pin, interval: "weekly", printer: SHOP.printer, lowDefault: 2,
    shopName: SHOP.name, shopPhone: SHOP.phone, shopAddress: SHOP.address, shopFooter: SHOP.footer,
  });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastId = useRef(1);

  const cfg: LocaleConfig = useMemo(
    () => ({
      ...APP_LOCALE,
      lang,
      digits: digitsMode === "latin" ? "latn" : DEFAULT_DIGITS[lang],
      money: currency === "rial" ? MONEY_UNITS.rial : MONEY_UNITS.toman,
    }),
    [lang, digitsMode, currency],
  );
  const fmt = useMemo(() => makeFmt(cfg), [cfg]);
  const invFmt = useMemo(() => makeFmt({ ...cfg, lang: "fa", digits: "arabext" }), [cfg]);
  const t: T = useCallback((key, params) => translate(lang, key, params), [lang]);
  const tr: Tr = useCallback((fa, params) => translateFa(lang, fa, params), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => applyTheme(settings.theme), [settings.theme]);
  useEffect(() => {
    if (!toastMsg) return;
    toastTimer.current = setTimeout(() => setToastMsg(null), 3000);
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [toastMsg]);

  const toast = useCallback((message: string, tone?: "ok" | "warn") => {
    toastId.current += 1;
    setToastMsg({ id: toastId.current, message, tone });
  }, []);
  const requestPin = useCallback((r: PinRequest) => setPin(r), []);
  const closePin = useCallback(() => setPin(null), []);
  const setPrivacy = useCallback((v: boolean) => setPrivacyState(v), []);
  const togglePrivacy = useCallback(() => {
    if (!privacy) {
      setPrivacyState(true);
      toast("حریم خصوصی روشن شد");
      return;
    }
    setPin({
      reason: "برای دیدن بهای تمام‌شده و سود",
      action: "نمایش اطلاعات مالی",
      onSuccess: () => {
        setPrivacyState(false);
        toast("حریم خصوصی خاموش شد، با یک ضربه دوباره روشن می‌شود", "ok");
      },
    });
  }, [privacy, toast]);

  const value: Session = {
    lang, setLang: setLangState, digitsMode, setDigitsMode, currency, setCurrency, privacy, setPrivacy, t, tr, fmt, invFmt,
    toast, toastMsg, pin, requestPin, closePin, togglePrivacy,
    settings, setSettings: (p) => setSettingsState((s) => ({ ...s, ...p })), appUnlocked, setAppUnlocked,
    demoOpen, setDemoOpen, resetKey, bumpReset: () => setResetKey((k) => k + 1),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const c = useContext(Ctx);
  if (!c) throw new Error("SessionProvider missing");
  return c;
}

/** Query string read once at mount (the `?state=` of a screen). Unknown values fall back to normal. */
export function useQ() {
  const sp = useSearchParams();
  return sp;
}
