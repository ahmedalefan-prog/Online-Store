"use client";
// 7/30-day sales area chart. Flat tint (no gradient), dashed average, today's point ringed.
// Gaps (null = shop closed) break the line: nothing is drawn across a day without data.
export type SalesPoint = { label: string; v: number | null };

const W = 342;
const H = 120;
const PAD_X = 6;
const TOP = 10;

export function SalesChart({ points, average, label }: { points: SalesPoint[]; average: number; label: string }) {
  const vals = points.map((p) => p.v).filter((v): v is number => v !== null);
  const max = Math.max(...vals, average, 1) * 1.08;
  const n = points.length;
  const x = (i: number) => PAD_X + (i * (W - 2 * PAD_X)) / Math.max(n - 1, 1);
  const y = (v: number) => TOP + (1 - v / max) * (H - TOP);
  // Runs of consecutive non-null points.
  const runs: { i: number; v: number }[][] = [];
  points.forEach((p, i) => {
    if (p.v === null) return;
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1].i === i - 1) last.push({ i, v: p.v });
    else runs.push([{ i, v: p.v }]);
  });
  const lastPt = points[n - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full">
      {average > 0 ? <line x1="0" x2={W} y1={y(average)} y2={y(average)} stroke="var(--color-muted)" strokeWidth="1" strokeDasharray="4 4" opacity="0.55" /> : null}
      {runs.map((run, k) =>
        run.length > 1 ? (
          <g key={k}>
            <polygon points={`${run.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")} ${x(run[run.length - 1].i)},${H} ${x(run[0].i)},${H}`} fill="var(--color-green-area)" />
            <polyline points={run.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")} fill="none" stroke="var(--color-green-line)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        ) : (
          <circle key={k} cx={x(run[0].i)} cy={y(run[0].v)} r="3" fill="var(--color-green-line)" />
        ),
      )}
      {lastPt && lastPt.v !== null ? <circle cx={x(n - 1)} cy={y(lastPt.v)} r="5" fill="var(--color-panel)" stroke="var(--color-green-line)" strokeWidth="2.5" /> : null}
    </svg>
  );
}
