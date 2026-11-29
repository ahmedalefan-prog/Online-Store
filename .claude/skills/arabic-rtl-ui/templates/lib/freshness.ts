export type Freshness = "live" | "stale" | "offline" | "unknown";

export const STALE_FACTOR = 1.5;
export const OFFLINE_FACTOR = 3;

/** Classifies how current a device's data is, from its last report and expected report interval. */
export function deviceFreshness(
  lastSeen: Date | string | number | null | undefined,
  expectedIntervalMs: number,
  now: number = Date.now(),
): Freshness {
  if (lastSeen === null || lastSeen === undefined) return "unknown";
  const ts = new Date(lastSeen).getTime();
  if (!Number.isFinite(ts)) return "unknown";
  const age = Math.max(0, now - ts); // clock skew: a future timestamp counts as fresh
  if (age <= expectedIntervalMs * STALE_FACTOR) return "live";
  if (age <= expectedIntervalMs * OFFLINE_FACTOR) return "stale";
  return "offline";
}

export const FRESHNESS_LABEL_AR: Record<Freshness, string> = {
  live: "متصل",
  stale: "بيانات متأخرة",
  offline: "غير متصل",
  unknown: "لم يتصل بعد",
};
