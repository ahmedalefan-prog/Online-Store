"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useDataControl, useIsNativeData } from "@/lib/data/provider";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Button, Chip, IconButton, Segmented, Switch } from "./ui";

/** The demo database (web preview only, lib/db/seed.ts) is created with this privacy PIN. */
const DEMO_PIN = "1234";

export function DemoBanner() {
  const { t, setDemoOpen } = useSession();
  return (
    <div
      onClick={() => setDemoOpen(true)}
      className="demo-banner glass fixed inset-x-0 top-0 z-[60] flex h-[var(--banner-h)] items-end justify-center pb-1 text-center text-xs font-semibold text-ink"
      style={{ paddingTop: "var(--inset-top)" }}
    >
      <span className="px-3">{t("demo.banner")}</span>
    </div>
  );
}

export function DemoPanel() {
  const { tr, t, fmt, demoOpen, setDemoOpen, lang, setLang, privacy, setPrivacy, toast, settings, setAppUnlocked } = useSession();
  const { resetDemo } = useDataControl();
  const native = useIsNativeData();
  const router = useRouter();
  const mins = settings.lockMinutes;
  return (
    <Sheet open={demoOpen} onClose={() => setDemoOpen(false)} title={t("demo.title")}>
      <div className="space-y-4 pt-2">
        <div className="space-y-2">
          <p className="text-sm font-semibold">{t("demo.lang")}</p>
          <Segmented label={t("demo.lang")} value={lang} onChange={setLang} options={[{ value: "fa", label: "فارسی" }, { value: "ar", label: tr("العربية") }]} />
        </div>
        <Switch checked={!privacy} onChange={(v) => setPrivacy(!v)} label={t("demo.privacy")} />
        {native ? null : <p className="text-sm text-muted">{t("demo.pin", { pin: fmt.digits(DEMO_PIN) })}</p>}
        <div className="flex flex-col gap-2">
          <Button variant="secondary" icon="lock" onClick={() => { setDemoOpen(false); if (mins === null) { toast(t("demo.backgroundNone"), "warn"); return; } setPrivacy(true); toast(t("demo.backgroundDone", { n: fmt.id(mins) })); }}>{t("demo.background", { n: mins === null ? "—" : fmt.id(mins) })}</Button>
          <Button variant="secondary" icon="fingerprint" onClick={() => { setDemoOpen(false); if (!settings.appLock) { toast(tr("قفل هنگام باز کردن برنامه در تنظیمات خاموش است"), "warn"); return; } setAppUnlocked(false); router.push("/lock/"); }}>{t("demo.lockApp")}</Button>
          {native ? null : <Button variant="secondary" icon="refresh" onClick={() => { resetDemo(); setDemoOpen(false); toast(t("demo.resetDone")); }}>{t("demo.reset")}</Button>}
        </div>
      </div>
    </Sheet>
  );
}

export function Toast() {
  const { toastMsg } = useSession();
  if (!toastMsg) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-h)+4.75rem)] z-[70] flex justify-center px-4">
      <div role="status" aria-live="polite" className="pointer-events-auto flex max-w-sm items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-semibold text-accent-ink shadow-float">
        <Icon name={toastMsg.tone === "warn" ? "alert" : "check"} size={18} />
        <span>{toastMsg.message}</span>
      </div>
    </div>
  );
}

const TABS = [
  { id: "home", href: "/", key: "nav.home", icon: "home" },
  { id: "orders", href: "/orders", key: "nav.orders", icon: "orders" },
  { id: "quick", href: "/quick-sale", key: "nav.quick", icon: "bolt" },
  { id: "products", href: "/products", key: "nav.products", icon: "box" },
  { id: "more", href: "/more", key: "nav.more", icon: "grid" },
] as const;
export type TabId = (typeof TABS)[number]["id"];

function TabBar({ active }: { active: TabId }) {
  const { t } = useSession();
  return (
    <nav aria-label={t("nav.main")} className="glass fixed inset-x-0 bottom-0 z-40 pb-inset">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((tab) => {
          const on = tab.id === active;
          return (
            <li key={tab.id}>
              <Link href={tab.href} aria-current={on ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-xs ${on ? "font-semibold text-ink" : "font-normal text-muted-strong"}`}>
                {on ? <span className="absolute inset-x-4 top-0 h-[3px] rounded-full bg-ink" aria-hidden="true" /> : null}
                <Icon name={tab.icon} size={24} />
                <span>{t(tab.key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** `watchId`: element id; the pill stays hidden until that element has scrolled above the viewport (Home: the action row). */
export function CreateFab({ watchId }: { watchId?: string }) {
  const { tr, t, privacy } = useSession();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [shown, setShown] = useState(!watchId);
  useEffect(() => {
    if (!watchId) return;
    const el = document.getElementById(watchId);
    if (!el) { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id); }
    const io = new IntersectionObserver(([e]) => setShown(!e.isIntersecting && e.boundingClientRect.bottom < 96), { rootMargin: "-96px 0px 0px 0px" }); // 96 px = banner + glass header: "above" means hidden under them
    io.observe(el);
    return () => io.disconnect();
  }, [watchId]);
  const items = [
    { href: "/orders/new", label: tr("سفارش جدید"), icon: "orders" },
    { href: "/quick-sale", label: tr("فروش سریع"), icon: "bolt" },
    { href: "/purchases/new", label: tr("دریافت کالا"), icon: "truck", lock: true },
    { href: "/expenses?sheet=add", label: tr("ثبت هزینه"), icon: "wallet" },
    { href: "/products/new", label: tr("محصول جدید"), icon: "box" },
  ];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t("c.create")} aria-haspopup="dialog"
        aria-hidden={!shown || undefined} tabIndex={shown ? undefined : -1}
        className={`glass fixed end-4 bottom-[calc(var(--tabbar-h)+0.75rem)] z-40 flex transition-opacity duration-200 ${shown ? "opacity-100" : "pointer-events-none opacity-0"} h-12 items-center gap-1.5 rounded-full px-5 text-sm font-semibold text-ink drop-shadow-[0_4px_12px_rgb(15_15_15/0.24)] active:bg-soft`}>
        <Icon name="plus" size={20} />
        <span>{t("c.create")}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("c.create")}>
        <ul className="space-y-1 pt-1" data-from={pathname}>
          {items.map((it) => (
            <li key={it.href}>
              <Link href={it.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center gap-3 rounded-lg px-2 font-semibold hover:bg-soft active:bg-line">
                <Icon name={it.icon} className="text-ink" />
                <span className="flex-1">{it.label}</span>
                {it.lock && privacy ? <Icon name="lock" size={18} className="text-muted" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

export function TabHeader({ title, extra, sub }: { title: string; extra?: ReactNode; sub?: ReactNode }) {
  const { t, privacy, togglePrivacy } = useSession();
  return (
    <header className="glass sticky top-banner z-30">
      <div className="mx-auto flex h-14 max-w-lg items-center gap-1 ps-4 pe-2">
        <div className="min-w-0 flex-1"><h1 className="truncate text-base font-semibold leading-tight">{title}</h1>{sub ? <p className="truncate text-xs text-muted">{sub}</p> : null}</div>
        {extra}
        <IconButton icon="search" label={t("c.search")} href="/search" />
        <IconButton icon={privacy ? "eyeOff" : "eye"} label={privacy ? t("c.privacyOn") : t("c.privacyOff")} pressed={!privacy} onClick={togglePrivacy} />
      </div>
    </header>
  );
}

export function DetailHeader({ title, backHref, extra, sub }: { title: string; backHref: string; extra?: ReactNode; sub?: ReactNode }) {
  const { t, privacy, togglePrivacy } = useSession();
  return (
    <header className="glass sticky top-banner z-30">
      <div className="mx-auto flex h-14 max-w-lg items-center gap-1 ps-1 pe-2">
        <IconButton icon="back" label={t("c.back")} href={backHref} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold leading-tight">{title}</h1>
          {sub ? <p className="truncate text-xs text-muted">{sub}</p> : null}
        </div>
        {extra}
        <IconButton icon={privacy ? "eyeOff" : "eye"} label={privacy ? t("c.privacyOn") : t("c.privacyOff")} pressed={!privacy} onClick={togglePrivacy} />
      </div>
    </header>
  );
}

/** Full-screen working header: close at the start side (no eye, no search). */
export function WorkHeader({ title, closeHref, extra }: { title: string; closeHref: string; extra?: ReactNode }) {
  const { t } = useSession();
  return (
    <header className="glass sticky top-banner z-30">
      <div className="mx-auto flex h-14 max-w-lg items-center gap-1 ps-1 pe-2">
        <IconButton icon="x" label={t("c.close")} href={closeHref} />
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h1>
        {extra}
      </div>
    </header>
  );
}

export function Screen({ header, tab, fab, fabWatch, bar, children, barHeight = "7.5rem" }: { header: ReactNode; tab?: TabId; fab?: boolean; fabWatch?: string; bar?: ReactNode; children: ReactNode; barHeight?: string }) {
  return (
    <>
      {header}
      <main className="mx-auto w-full max-w-lg" style={{ paddingBottom: tab ? `calc(var(--tabbar-h) + ${fab ? "5rem" : "1.5rem"})` : `calc(${bar ? barHeight : "2rem"} + var(--inset-bottom))` }}>{children}</main>
      {fab ? <CreateFab watchId={fabWatch} /> : null}
      {tab ? <TabBar active={tab} /> : null}
      {bar ? (
        <div className="glass fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto max-w-lg px-4 pt-3 pb-safe">{bar}</div>
        </div>
      ) : null}
    </>
  );
}

export function Scroller({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none]">{children}</div>
  );
}

export { Chip };
