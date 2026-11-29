"use client";
// The data layer of the app (replaces the prototype's in-memory store).
//  - Android (Capacitor): openNativeDatabase() -> prepareDatabase(db)            (lib/native/sqlite-driver.ts, lib/db/open.ts)
//  - Web preview:         sql.js (public/sql-wasm.wasm) + openMemoryDatabase({ seed: true, device: true })
//                         `?db=empty` opens an EMPTY database instead (first-run and empty-state screens).
// Screens never touch SQL: they call `repo.*` through useQuery / usePaged (reads, re-run after every write) and useRun (writes).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SqlDriver } from "../db/driver";
import type { Repo } from "../db/repositories";
import { isNative } from "../native/platform";

export type { Repo };
type Open = { db: SqlDriver; repo: Repo; native: boolean };
export type DataStatus = { phase: "loading" } | { phase: "error"; message: string } | ({ phase: "ready" } & Open);

type Ctx = { status: DataStatus; version: number; bump: () => void; retry: () => void; resetDemo: () => void };
const DataCtx = createContext<Ctx | null>(null);

async function openAll(): Promise<Open> {
  if (isNative()) {
    const { openNativeDatabase } = await import("../native/sqlite-driver");
    const { prepareDatabase } = await import("../db/open");
    const db = await openNativeDatabase();
    return { db, repo: await prepareDatabase(db), native: true };
  }
  const { openMemoryDatabase } = await import("../db/open");
  const empty = new URLSearchParams(window.location.search).get("db") === "empty";
  const { db, repo } = await openMemoryDatabase({ seed: !empty, device: !empty, // the browser build of sql.js asks for sql-wasm-browser.wasm; both files are the same bytes, public/ carries sql-wasm.wasm once
    locateFile: (f) => (f.endsWith(".wasm") ? "/sql-wasm.wasm" : `/${f}`) });
  return { db, repo, native: false };
}

// One open per page load, also under React strict mode (effects run twice in development).
let opening: Promise<Open> | null = null;
const openOnce = () => (opening ??= openAll());

export function DataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DataStatus>({ phase: "loading" });
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    openOnce().then(
      (o) => alive && setStatus({ phase: "ready", ...o }),
      (e) => {
        opening = null;
        if (alive) setStatus({ phase: "error", message: e instanceof Error ? e.message : String(e) });
      },
    );
    return () => { alive = false; };
  }, [attempt]);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const retry = useCallback(() => { opening = null; setStatus({ phase: "loading" }); setAttempt((a) => a + 1); }, []);
  /** Web preview only: throw the database away and load the demo data again. */
  const resetDemo = useCallback(() => {
    opening = null;
    setStatus({ phase: "loading" });
    setVersion((v) => v + 1);
    setAttempt((a) => a + 1);
  }, []);
  const value = useMemo(() => ({ status, version, bump, retry, resetDemo }), [status, version, bump, retry, resetDemo]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

function useCtx(): Ctx {
  const c = useContext(DataCtx);
  if (!c) throw new Error("DataProvider missing");
  return c;
}
export const useDataStatus = () => useCtx().status;
export const useDataControl = () => { const c = useCtx(); return { retry: c.retry, resetDemo: c.resetDemo, bump: c.bump }; };

/** Only rendered below DataGate, which shows the loading and error states, so the repo exists here. */
export function useRepo(): Repo {
  const s = useCtx().status;
  if (s.phase !== "ready") throw new Error("Database not ready");
  return s.repo;
}
export const useDb = (): SqlDriver => {
  const s = useCtx().status;
  if (s.phase !== "ready") throw new Error("Database not ready");
  return s.db;
};
export const useIsNativeData = (): boolean => { const s = useCtx().status; return s.phase === "ready" && s.native; };
export const useVersion = () => useCtx().version;

const asError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)));

export type QueryState<T> = { data: T | undefined; loading: boolean; error: Error | null; reload: () => void };
/**
 * Runs a read and runs it again after every successful write (the provider bumps a version counter) or when `deps` change.
 * While it re-runs after a write the old data stays (no flicker); after `deps` change `data` is undefined until the new result is in.
 */
export function useQuery<T>(fn: (repo: Repo) => Promise<T>, deps: readonly unknown[] = []): QueryState<T> {
  const repo = useRepo();
  const version = useVersion();
  const sig = JSON.stringify(deps);
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  const [res, setRes] = useState<{ sig: string; data?: T; error?: Error } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fnRef.current(repo).then(
      (data) => alive && setRes({ sig, data }),
      (e) => alive && setRes({ sig, error: asError(e) }),
    );
    return () => { alive = false; };
  }, [repo, version, sig, tick]);
  const cur = res && res.sig === sig ? res : null;
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: cur?.data, loading: cur === null, error: cur?.error ?? null, reload };
}

export type PagedState<T> = { items: T[]; loading: boolean; error: Error | null; hasMore: boolean; loadingMore: boolean; loadMore: () => void; reload: () => void };
/**
 * Keyset paging: `fetchPage(repo, after, limit)` returns the rows after the last row of the previous page. The first page loads at once,
 * more on `loadMore()`. After a write the pages loaded so far are fetched again in one query (limit = rows loaded), so the list stays where it is.
 */
export function usePaged<T, C = T>(fetchPage: (repo: Repo, after: C | null, limit: number) => Promise<T[]>, pageSize: number, deps: readonly unknown[] = [], cursor?: (last: T) => C): PagedState<T> {
  const repo = useRepo();
  const version = useVersion();
  const sig = JSON.stringify(deps);
  const fnRef = useRef(fetchPage);
  const curRef = useRef(cursor);
  useEffect(() => { fnRef.current = fetchPage; curRef.current = cursor; });
  const loaded = useRef({ sig: "", count: pageSize });
  const [st, setSt] = useState<{ sig: string; items: T[]; done: boolean; error?: Error } | null>(null);
  const [more, setMore] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    if (loaded.current.sig !== sig) loaded.current = { sig, count: pageSize };
    const limit = Math.max(pageSize, loaded.current.count);
    fnRef.current(repo, null, limit).then(
      (items) => { if (alive) { loaded.current.count = items.length; setSt({ sig, items, done: items.length < limit }); } },
      (e) => alive && setSt({ sig, items: [], done: true, error: asError(e) }),
    );
    return () => { alive = false; };
  }, [repo, version, sig, pageSize, tick]);
  const cur = st && st.sig === sig ? st : null;
  const loadMore = useCallback(() => {
    if (!cur || cur.done || more) return;
    setMore(true);
    const last = cur.items[cur.items.length - 1];
    const after = last === undefined ? null : curRef.current ? curRef.current(last) : (last as unknown as C);
    fnRef.current(repo, after, pageSize).then(
      (items) => {
        loaded.current.count += items.length;
        setSt((s) => (s && s.sig === sig ? { ...s, items: [...s.items, ...items], done: items.length < pageSize } : s));
        setMore(false);
      },
      (e) => { setSt((s) => (s ? { ...s, error: asError(e) } : s)); setMore(false); },
    );
  }, [cur, more, repo, pageSize, sig]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { items: cur?.items ?? [], loading: cur === null, error: cur?.error ?? null, hasMore: !!cur && !cur.done, loadingMore: more, loadMore, reload };
}

export type RunResult<T> = { ok: true; value: T } | { ok: false; error: unknown };
/** Writes: `run((repo) => repo.orders.deliverOrder(n))`. Bumps the version after success so every screen re-reads; never throws. */
export function useRun() {
  const repo = useRepo();
  const bump = useCtx().bump;
  return useCallback(async <T,>(fn: (repo: Repo) => Promise<T>): Promise<RunResult<T>> => {
    try {
      const value = await fn(repo);
      bump();
      return { ok: true, value };
    } catch (error) {
      return { ok: false, error };
    }
  }, [repo, bump]);
}
