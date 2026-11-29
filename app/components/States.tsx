"use client";
// Loading / error states shared by every screen that reads from the database (ui-quality section 4: loading, empty, error).
import type { ReactNode } from "react";
import type { QueryState } from "@/lib/data/provider";
import { useSession } from "@/lib/session";
import { Button, Notice } from "./ui";

export function Skeleton({ rows = 4, card = true }: { rows?: number; card?: boolean }) {
  const { tr } = useSession();
  return (
    <div role="status" aria-busy="true" aria-label={tr("در حال بارگذاری")} className={`${card ? "card" : ""} divide-y divide-line overflow-hidden`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-16 animate-pulse items-center gap-3 px-4 py-3">
          <span className="size-10 shrink-0 rounded-lg bg-soft" />
          <span className="flex-1 space-y-2"><span className="block h-3 w-2/3 rounded bg-soft" /><span className="block h-3 w-1/3 rounded bg-soft" /></span>
        </div>
      ))}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error?: Error | null; onRetry?: () => void }) {
  const { tr } = useSession();
  return (
    <div className="space-y-3 p-4">
      <Notice tone="danger" action={onRetry ? <Button size="sm" variant="secondary" onClick={onRetry}>{tr("تلاش دوباره")}</Button> : undefined}>{tr("خواندن اطلاعات انجام نشد.")}</Notice>
      {error ? <p className="break-words text-xs text-muted" dir="ltr">{error.message}</p> : null}
    </div>
  );
}

/** Shows the skeleton while a query loads, the error state when it fails, and `children(data)` otherwise. */
export function QueryView<T>({ q, rows, skeleton, children }: { q: QueryState<T>; rows?: number; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
  if (q.data === undefined) return <div className="px-4 pt-3">{skeleton ?? <Skeleton rows={rows} />}</div>;
  return <>{children(q.data)}</>;
}
