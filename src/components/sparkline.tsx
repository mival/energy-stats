import type { MonthConsumption } from "@/lib/consumption";

const W = 120;
const H = 32;
const GAP = 2;

/**
 * Small bar chart of monthly consumption. One series, so no legend.
 * Each bar has a <title> with the month and the value for pointer users.
 */
export function Sparkline({
  months,
  label,
  formatMonth,
  formatValue,
}: {
  months: MonthConsumption[];
  label: string;
  formatMonth: (m: MonthConsumption) => string;
  formatValue: (v: number) => string;
}) {
  if (months.length < 2) return null;
  const max = Math.max(...months.map((m) => m.consumption), 0);
  if (max <= 0) return null;
  const bar = (W - GAP * (months.length - 1)) / months.length;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-2 h-8 w-full"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {months.map((m, i) => {
        const h = Math.max(1, (m.consumption / max) * H);
        return (
          <rect
            key={`${m.year}-${m.month}`}
            x={i * (bar + GAP)}
            y={H - h}
            width={bar}
            height={h}
            rx={1}
            fill="var(--series-1)"
          >
            <title>{`${formatMonth(m)}: ${formatValue(m.consumption)}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}
