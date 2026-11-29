// Decorative barcode drawn from the digits (the prototype never encodes a real symbology). Digits below are always Latin.
export function Barcode({ code, height = 44 }: { code: string; height?: number }) {
  const bars: { x: number; w: number }[] = [];
  let x = 4;
  for (const ch of `5${code}5`) {
    const d = Number(ch);
    const w1 = 1 + (d % 3);
    const gap = 1 + ((d + 1) % 2);
    const w2 = 1 + ((d * 7) % 2);
    bars.push({ x, w: w1 });
    x += w1 + gap;
    bars.push({ x, w: w2 });
    x += w2 + 1;
  }
  return (
    <svg viewBox={`0 0 ${x + 4} ${height}`} width="100%" height={height} preserveAspectRatio="none" role="img" aria-label={`بارکد ${code}`}>
      {bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#111" />)}
    </svg>
  );
}
