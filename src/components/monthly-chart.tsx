import type { MonthConsumption } from "@/lib/consumption";

const WIDTH = 720;
const HEIGHT = 260;
const PAD = { top: 12, right: 8, bottom: 28, left: 52 };
const SLOTS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
];

function niceMax(value: number) {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * exp >= value / 4) ?? 10;
  return Math.ceil(value / (step * exp)) * step * exp;
}

/** A bar with a rounded top. The bottom stays square on the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Monthly consumption as grouped bars: 12 month groups, one bar per year (max. 4 years,
 * the newest year first in the slot order). Incomplete months are lighter.
 */
export function MonthlyChart({
  months,
  unit,
  locale,
  incompleteLabel,
}: {
  months: MonthConsumption[];
  unit: string;
  locale: string;
  incompleteLabel: string;
}) {
  const years = [...new Set(months.map((m) => m.year))]
    .sort((a, b) => b - a)
    .slice(0, 4);
  if (years.length === 0) return null;
  const shown = months.filter((m) => years.includes(m.year));
  const max = niceMax(Math.max(...shown.map((m) => m.consumption), 0));
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const groupW = plotW / 12;
  const gap = 2;
  const barW = Math.max(
    2,
    (groupW * 0.8 - gap * (years.length - 1)) / years.length,
  );
  const monthNames = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { month: "short" }).format(
      new Date(2024, i, 15),
    ),
  );
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const ordered = [...years].reverse(); // oldest year on the left of each group

  return (
    <figure className="w-full">
      {years.length > 1 ? (
        <ul className="mb-2 flex flex-wrap gap-4 text-sm">
          {years.map((y, i) => (
            <li key={y} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-sm"
                style={{ background: SLOTS[i] }}
              />
              {y}
            </li>
          ))}
        </ul>
      ) : null}
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${years.join(", ")} (${unit})`}
      >
        {ticks.map((v) => {
          const y = PAD.top + plotH - (v / max) * plotH;
          return (
            <g key={v}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y}
                y2={y}
                stroke="var(--grid)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 6}
                y={y + 4}
                textAnchor="end"
                fontSize={11}
                fill="var(--muted)"
              >
                {number.format(v)}
              </text>
            </g>
          );
        })}
        {monthNames.map((name, month) => (
          <text
            key={name}
            x={PAD.left + groupW * month + groupW / 2}
            y={HEIGHT - 8}
            textAnchor="middle"
            fontSize={11}
            fill="var(--muted)"
          >
            {name}
          </text>
        ))}
        {ordered.map((year, orderIndex) => {
          const slot = years.indexOf(year);
          return shown
            .filter((m) => m.year === year)
            .map((m) => {
              const h = (Math.max(0, m.consumption) / max) * plotH;
              const groupStart = PAD.left + groupW * m.month + groupW * 0.1;
              const x = groupStart + orderIndex * (barW + gap);
              const y = PAD.top + plotH - h;
              return (
                <g key={`${m.year}-${m.month}`}>
                  {/* A hit area larger than the bar, for the tooltip. */}
                  <rect
                    x={x}
                    y={PAD.top}
                    width={barW}
                    height={plotH}
                    fill="transparent"
                  >
                    <title>
                      {`${monthNames[m.month]} ${m.year}: ${number.format(m.consumption)} ${unit}${m.complete ? "" : ` (${incompleteLabel})`}`}
                    </title>
                  </rect>
                  {h > 0 ? (
                    <path
                      d={barPath(x, y, barW, h)}
                      fill={SLOTS[slot]}
                      opacity={m.complete ? 1 : 0.45}
                      pointerEvents="none"
                    />
                  ) : null}
                </g>
              );
            });
        })}
        <line
          x1={PAD.left}
          x2={WIDTH - PAD.right}
          y1={PAD.top + plotH}
          y2={PAD.top + plotH}
          stroke="var(--muted)"
          strokeWidth={1}
        />
      </svg>
    </figure>
  );
}
