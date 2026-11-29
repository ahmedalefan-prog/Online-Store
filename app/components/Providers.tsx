"use client";
import { Suspense, type ReactNode } from "react";
import { DataProvider } from "@/lib/data/store";
import { SessionProvider } from "@/lib/session";
import { DemoBanner, DemoPanel, Toast } from "./Shell";
import { GlobalPin } from "./PinSheet";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <SessionProvider>
        <DataProvider>
          <DemoBanner />
          {children}
          <DemoPanel />
          <GlobalPin />
          <Toast />
        </DataProvider>
      </SessionProvider>
    </Suspense>
  );
}
