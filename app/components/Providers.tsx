"use client";
import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DataProvider } from "@/lib/data/store";
import { SessionProvider, useSession } from "@/lib/session";
import { DemoBanner, DemoPanel, Toast } from "./Shell";
import { GlobalPin } from "./PinSheet";

/** App-open lock: until the owner passes /lock nothing else is shown. /setup is exempt (first run has no lock yet). */
function LockGate({ children }: { children: ReactNode }) {
  const { settings, appUnlocked } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const onLock = pathname.startsWith("/lock");
  const exempt = onLock || pathname.startsWith("/setup");
  const locked = settings.appLock && !appUnlocked && !exempt;
  useEffect(() => {
    if (locked) router.replace("/lock/");
  }, [locked, router]);
  return locked ? null : <>{children}</>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <SessionProvider>
        <DataProvider>
          <DemoBanner />
          <LockGate>{children}</LockGate>
          <DemoPanel />
          <GlobalPin />
          <Toast />
        </DataProvider>
      </SessionProvider>
    </Suspense>
  );
}
