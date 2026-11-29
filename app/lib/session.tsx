"use client";
// Session: language, digits, currency, privacy, toast and the PIN request.
// Persistent values live in the database (settings table, device_local table) and are read through the data layer;
// only the theme (a phone preference, not business data) is kept in localStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { APP_LOCALE, DEFAULT_DIGITS, MONEY_UNITS, type LocaleConfig, type UiLang } from "./format";
import { makeFmt, type Fmt } from "./fmt";
import { translate, translateFa, type T, type Tr } from "./i18n";
import { applyTheme } from "./theme";
import { useDataControl, useDataStatus, useVersion } from "./data/provider";
import type { Settings as DbSettings } from "./db/repositories/settings";
import type { DeviceLocal } from "./db/repositories/deviceLocal";
import type { Repo } from "./db/repositories";

export type PinRequest = { reason: string; action: string; onSuccess?: () => void; onCancel?: () => void };
export type Settings = {
  /** Minutes in the background before privacy turns back on; null = only when the app restarts. */
  lockMinutes: number | null;
  /** App-open lock with the phone's screen lock or fingerprint (device-only setting, ADR-008). */
  appLock: boolean;
  /** Colour scheme: follow the phone (default), or force light or dark. */
  theme: "system" | "light" | "dark";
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
  /** Persian source text in, text in the current UI language out (Arabic dictionary in lib/i18n-ar.ts). */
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
  /** Writes the changed settings to the database (and the theme to localStorage). */
  setSettings: (p: Partial<Settings>) => void;
  /** False until the settings have been read from the database. */
  settingsReady: boolean;
  /** App-open lock: false until the owner passes the lock screen (or `?lock=off`). */
  appUnlocked: boolean;
  setAppUnlocked: (v: boolean) => void;
  demoOpen: boolean;
  setDemoOpen: (v: boolean) => void;
};

const Ctx = createContext<Session | null>(null);

const THEME_KEY = "theme";
function readTheme(sp: URLSearchParams): Settings["theme"] {
  const q = sp.get("theme");
  if (q === "dark" || q === "light") return q;
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    if (v === "dark" || v === "light") return v;
  } catch { /* storage blocked */ }
  return "system";
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const sp = useSearchParams();
  const status = useDataStatus();
  const version = useVersion();
  const { bump } = useDataControl();
  const [row, setRow] = useState<{ s: DbSettings; d: DeviceLocal } | null>(null);
  const [langOverride, setLangOverride] = useState<UiLang | null>(null);
  const [digitsOverride, setDigitsOverride] = useState<"local" | "latin" | null>(null);
  const [currencyOverride, setCurrencyOverride] = useState<"toman" | "rial" | null>(null);
  const [privacy, setPrivacyState] = useState<boolean>(() => !(sp.get("privacy") === "off"));
  const [toastMsg, setToastMsg] = useState<ToastMsg | null>(null);
  const [pin, setPin] = useState<PinRequest | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [appUnlocked, setAppUnlocked] = useState<boolean>(() => sp.get("lock") === "off");
  const [theme, setThemeState] = useState<Settings["theme"]>("system");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastId = useRef(1);

  // Settings and device-local flags, read again after every write.
  useEffect(() => {
    if (status.phase !== "ready") return;
    let alive = true;
    const { repo } = status;
    Promise.all([repo.settings.getSettings(), repo.deviceLocal.getDeviceLocal()]).then(([s, d]) => { if (alive) setRow({ s, d }); }, () => {});
    return () => { alive = false; };
  }, [status, version]);
  useEffect(() => { const id = requestAnimationFrame(() => setThemeState(readTheme(new URLSearchParams(window.location.search)))); return () => cancelAnimationFrame(id); }, []);
  useEffect(() => { document.documentElement.dataset.native = status.phase === "ready" && status.native ? "1" : ""; }, [status]);

  const langParam = sp.get("lang");
  const lang: UiLang = langOverride ?? (langParam === "ar" || langParam === "fa" ? langParam : row?.s.uiLanguage ?? "fa");
  const digitsMode = digitsOverride ?? (sp.get("state") === "rial-latin" ? "latin" : row?.s.digits ?? "local");
  const currency = currencyOverride ?? (sp.get("state") === "rial-latin" ? "rial" : row?.s.currencyDisplay ?? "toman");

  const cfg: LocaleConfig = useMemo(
    () => ({ ...APP_LOCALE, lang, digits: digitsMode === "latin" ? "latn" : DEFAULT_DIGITS[lang], money: currency === "rial" ? MONEY_UNITS.rial : MONEY_UNITS.toman }),
    [lang, digitsMode, currency],
  );
  const fmt = useMemo(() => makeFmt(cfg), [cfg]);
  const invFmt = useMemo(() => makeFmt({ ...cfg, lang: "fa", digits: "arabext" }), [cfg]);
  const t: T = useCallback((key, params) => translate(lang, key, params), [lang]);
  const tr: Tr = useCallback((fa, params) => translateFa(lang, fa, params), [lang]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    if (!toastMsg) return;
    toastTimer.current = setTimeout(() => setToastMsg(null), 3500);
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current); };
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
      toast(tr("حریم خصوصی روشن شد"));
      return;
    }
    setPin({
      reason: tr("برای دیدن بهای تمام‌شده و سود"),
      action: tr("نمایش اطلاعات مالی"),
      onSuccess: () => {
        setPrivacyState(false);
        toast(tr("حریم خصوصی خاموش شد، با یک ضربه دوباره روشن می‌شود"), "ok");
      },
    });
  }, [privacy, toast, tr]);

  const write = useCallback((fn: (repo: Repo) => Promise<unknown>) => {
    const repo = readyRepo(status);
    if (!repo) return;
    fn(repo).then(bump, () => toast(tr("ذخیره نشد؛ دوباره تلاش کنید"), "warn"));
  }, [status, bump, toast, tr]);
  const setLang = useCallback((l: UiLang) => { setLangOverride(l); write((r) => r.settings.updateSettings({ uiLanguage: l })); }, [write]);
  const setDigitsMode = useCallback((m: "local" | "latin") => { setDigitsOverride(m); write((r) => r.settings.updateSettings({ digits: m })); }, [write]);
  const setCurrency = useCallback((c: "toman" | "rial") => { setCurrencyOverride(c); write((r) => r.settings.updateSettings({ currencyDisplay: c })); }, [write]);

  const settings: Settings = useMemo(() => ({
    lockMinutes: row ? row.s.privacyRehideMinutes : 5,
    appLock: row ? row.d.appLockEnabled : true,
    theme,
    interval: row?.s.backupInterval ?? "monthly",
    printer: row?.d.printerId ?? null,
    lowDefault: row?.s.lowStockDefault ?? 2,
    shopName: row?.s.shopName ?? "",
    shopPhone: row?.s.shopPhone ?? "",
    shopAddress: row?.s.shopAddress ?? "",
    shopFooter: row?.s.invoiceFooter ?? "",
  }), [row, theme]);
  const setSettings = useCallback((p: Partial<Settings>) => {
    if (p.theme) {
      setThemeState(p.theme);
      try { window.localStorage.setItem(THEME_KEY, p.theme); } catch { /* storage blocked */ }
    }
    write(async (r) => {
      const db: Partial<DbSettings> = {};
      if (p.lockMinutes !== undefined) db.privacyRehideMinutes = p.lockMinutes;
      if (p.interval) db.backupInterval = p.interval;
      if (p.lowDefault !== undefined) db.lowStockDefault = p.lowDefault;
      if (p.shopName !== undefined) db.shopName = p.shopName;
      if (p.shopPhone !== undefined) db.shopPhone = p.shopPhone;
      if (p.shopAddress !== undefined) db.shopAddress = p.shopAddress;
      if (p.shopFooter !== undefined) db.invoiceFooter = p.shopFooter;
      if (Object.keys(db).length) await r.settings.updateSettings(db);
      if (p.appLock !== undefined) await r.deviceLocal.setAppLock(p.appLock);
      if (p.printer !== undefined) await r.deviceLocal.setPrinterId(p.printer);
    });
  }, [write]);

  const value: Session = {
    lang, setLang, digitsMode, setDigitsMode, currency, setCurrency, privacy, setPrivacy, t, tr, fmt, invFmt,
    toast, toastMsg, pin, requestPin, closePin, togglePrivacy,
    settings, setSettings, settingsReady: row !== null, appUnlocked, setAppUnlocked, demoOpen, setDemoOpen,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function readyRepo(s: ReturnType<typeof useDataStatus>) {
  return s.phase === "ready" ? s.repo : null;
}

export function useSession(): Session {
  const c = useContext(Ctx);
  if (!c) throw new Error("SessionProvider missing");
  return c;
}

/** Query string read once at mount (`?search=open`, `?sheet=filter`, ... of a screen). */
export function useQ() {
  const sp = useSearchParams();
  return sp;
}
