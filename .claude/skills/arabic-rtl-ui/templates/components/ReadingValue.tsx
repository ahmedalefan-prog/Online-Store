import { formatReading } from "@/lib/format";

type Props = {
  value: number | null | undefined;
  unit: string;
  fractionDigits?: number;
  dimmed?: boolean; // true when data is stale/offline
  className?: string;
};

/** A sensor reading isolated as LTR so "-3.2 °C" never reorders inside Arabic text. */
export function ReadingValue({ value, unit, fractionDigits = 1, dimmed = false, className = "" }: Props) {
  return (
    <bdi
      dir="ltr"
      className={`tabular-nums ${dimmed ? "text-slate-400" : ""} ${className}`.trim()}
    >
      {formatReading(value, unit, fractionDigits)}
    </bdi>
  );
}
