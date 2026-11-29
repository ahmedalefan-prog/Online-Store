"use client";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DataProvider, useDataControl, useDataStatus, useQuery, useDb } from "@/lib/data/provider";
import { getBackupPhotos } from "@/lib/data/photoStore";
import { finishPendingRestore } from "@/lib/db/backup";
import { isNative } from "@/lib/native/platform";
import { setPrivacyMode } from "@/lib/native/window-security";
import { SessionProvider, useSession } from "@/lib/session";
import { DemoBanner, DemoPanel, Toast } from "./Shell";
import { GlobalPin } from "./PinSheet";
import { Icon } from "./Icon";
import { Button, Notice } from "./ui";

/** Loading and error states of the database itself (opening, migrating). Everything below can assume `repo` exists. */
function DataGate({ children }: { children: ReactNode }) {
  const status = useDataStatus();
  const { retry } = useDataControl();
  const { tr } = useSession();
  if (status.phase === "ready") return <>{children}</>;
  return (
    <main className="mx-auto flex min-h-[60dvh] w-full max-w-lg flex-col items-center justify-center gap-4 px-6 text-center" aria-busy={status.phase === "loading"}>
      {status.phase === "loading" ? (
        <>
          <span className="size-8 animate-spin rounded-full border-[3px] border-line border-t-ink" aria-hidden="true" />
          <p className="text-sm text-muted" role="status">{tr("در حال آماده‌سازی اطلاعات…")}</p>
        </>
      ) : (
        <div className="w-full space-y-3">
          <Notice tone="danger">{tr("اطلاعات برنامه باز نشد. چیزی پاک نشده است؛ دوباره تلاش کنید.")}</Notice>
          <p className="break-words text-xs text-muted" dir="ltr">{status.message}</p>
          <Button full size="lg" icon="refresh" onClick={retry}>{tr("تلاش دوباره")}</Button>
        </div>
      )}
    </main>
  );
}

/**
 * Start-up routing (ADR-004/008): deviceLocal.startupRoute() decides between first-run setup, finishing an interrupted restore and Home;
 * with the app lock on, nothing but /lock is shown until the owner passes it. /setup and /lock are exempt.
 */
function Startup({ children }: { children: ReactNode }) {
  const { settings, settingsReady, appUnlocked } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const db = useDb();
  const { bump } = useDataControl();
  const route = useQuery((r) => r.deviceLocal.startupRoute());
  const r = route.data;
  const finishing = useRef(false);

  useEffect(() => {
    if (r !== "finish_restore" || finishing.current) return;
    finishing.current = true;
    getBackupPhotos().then((p) => finishPendingRestore(db, p)).catch(() => {}).finally(() => { finishing.current = false; bump(); });
  }, [r, db, bump]);

  const onSetup = pathname.startsWith("/setup");
  const onLock = pathname.startsWith("/lock");
  let target: string | null = null;
  if (r && r !== "home" && r !== "finish_restore") { if (!onSetup) target = r === "setup_pin" ? "/setup/?step=restore-pin" : "/setup/"; }
  else if (r === "home" && settingsReady && settings.appLock && !appUnlocked && !onLock && !onSetup) target = "/lock/";
  useEffect(() => { if (target) router.replace(target); }, [target, router]);

  if (route.error) return <main className="p-4"><Notice tone="danger">{route.error.message}</Notice></main>;
  if (!r || r === "finish_restore" || !settingsReady || target) return <div className="min-h-[60dvh]" aria-busy="true" />;
  return <>{children}</>;
}

/** Native only: privacy flag for the window, lock cover on pause, privacy and app lock again after the auto-lock time away (ADR-008). */
function AppLifecycle({ children }: { children: ReactNode }) {
  const { privacy, setPrivacy, settings, setAppUnlocked, tr } = useSession();
  const [covered, setCovered] = useState(false);
  const since = useRef<number | null>(null);
  const cfg = useRef({ minutes: settings.lockMinutes, lock: settings.appLock });
  useEffect(() => { cfg.current = { minutes: settings.lockMinutes, lock: settings.appLock }; }, [settings.lockMinutes, settings.appLock]);

  useEffect(() => { void setPrivacyMode(privacy); }, [privacy]);

  useEffect(() => {
    if (!isNative()) return;
    let remove: (() => void) | null = null;
    let gone = false;
    import("@capacitor/app").then(({ App }) => {
      App.addListener("appStateChange", ({ isActive }) => {
        if (!isActive) {
          since.current = Date.now();
          if (cfg.current.lock) setCovered(true);
          return;
        }
        const away = since.current === null ? 0 : Date.now() - since.current;
        since.current = null;
        const { minutes, lock } = cfg.current;
        const expired = minutes !== null && away >= minutes * 60_000;
        if (expired) setPrivacy(true);
        if (lock && expired) setAppUnlocked(false);
        setCovered(false);
      }).then((h) => { if (gone) void h.remove(); else remove = () => void h.remove(); });
    });
    return () => { gone = true; remove?.(); };
  }, [setPrivacy, setAppUnlocked]);

  return (
    <>
      {children}
      {covered ? (
        <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-3 bg-surface" role="presentation">
          <span className="flex size-20 items-center justify-center rounded-full border border-line bg-panel text-ink"><Icon name="lock" size={32} /></span>
          <span className="sr-only">{tr("برنامه قفل است")}</span>
        </div>
      ) : null}
    </>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <DataProvider>
        <SessionProvider>
          <DemoBanner />
          <DataGate>
            <AppLifecycle>
              <Startup>{children}</Startup>
              <DemoPanel />
              <GlobalPin />
            </AppLifecycle>
          </DataGate>
          <Toast />
        </SessionProvider>
      </DataProvider>
    </Suspense>
  );
}
