import { formatRelative } from "@/lib/format";
import { FRESHNESS_LABEL_AR, type Freshness } from "@/lib/freshness";

const STYLE: Record<Freshness, string> = {
  live: "bg-white text-slate-700 ring-slate-300", // ISA-101: normal stays neutral; the dot carries the signal
  stale: "bg-amber-50 text-amber-700 ring-amber-500/40",
  offline: "bg-slate-100 text-slate-600 ring-slate-400/40",
  unknown: "bg-slate-100 text-slate-600 ring-slate-400/40",
};

const DOT: Record<Freshness, string> = {
  live: "bg-green-600",
  stale: "bg-amber-500",
  offline: "bg-slate-400",
  unknown: "bg-slate-300",
};

type Props = { freshness: Freshness; lastSeen?: Date | string | number | null };

/** Status with text, never colour alone. Shows how long ago the device reported when not live. */
export function DeviceStatusBadge({ freshness, lastSeen }: Props) {
  const showAge = freshness !== "live" && lastSeen != null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm ring-1 ring-inset ${STYLE[freshness]}`}
    >
      <span aria-hidden className={`size-2 rounded-full ${DOT[freshness]}`} />
      {FRESHNESS_LABEL_AR[freshness]}
      {showAge && <span className="text-xs opacity-80">· {formatRelative(lastSeen)}</span>}
    </span>
  );
}
