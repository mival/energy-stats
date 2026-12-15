// Consumption calculations from meter readings. Pure functions, no database access.

export type ReadingPoint = {
  readAt: Date;
  value: number;
  type: "regular" | "replacement";
  oldMeterFinalValue: number | null;
};

export type Interval = {
  from: Date;
  to: Date;
  days: number;
  consumption: number;
  perDay: number;
};

export type MonthConsumption = {
  year: number;
  /** 0 = January */
  month: number;
  consumption: number;
  /** True when readings exist before the start and after the end of the month. */
  complete: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function sortByDate(points: ReadingPoint[]) {
  return [...points].sort((a, b) => a.readAt.getTime() - b.readAt.getTime());
}

/** Consumption between each pair of consecutive readings. */
export function intervals(points: ReadingPoint[]): Interval[] {
  const sorted = sortByDate(points);
  const result: Interval[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    const end =
      cur.type === "replacement"
        ? (cur.oldMeterFinalValue ?? prev.value)
        : cur.value;
    const consumption = round(end - prev.value);
    const days = (cur.readAt.getTime() - prev.readAt.getTime()) / DAY_MS;
    result.push({
      from: prev.readAt,
      to: cur.readAt,
      days,
      consumption,
      perDay: days > 0 ? consumption / days : 0,
    });
  }
  return result;
}

/** Total consumption since the first reading, at the time of each reading. */
function cumulative(points: ReadingPoint[]) {
  const sorted = sortByDate(points);
  const list = intervals(sorted);
  const out: { t: number; c: number }[] = [];
  let total = 0;
  sorted.forEach((p, i) => {
    if (i > 0) total += list[i - 1].consumption;
    out.push({ t: p.readAt.getTime(), c: total });
  });
  return out;
}

/** Linear interpolation of the cumulative consumption at time t. Null outside the readings. */
function cumulativeAt(
  series: { t: number; c: number }[],
  t: number,
): number | null {
  if (series.length === 0 || t < series[0].t || t > series[series.length - 1].t)
    return null;
  for (let i = 1; i < series.length; i++) {
    const a = series[i - 1];
    const b = series[i];
    if (t <= b.t) {
      if (b.t === a.t) return b.c;
      return a.c + ((b.c - a.c) * (t - a.t)) / (b.t - a.t);
    }
  }
  return series[series.length - 1].c;
}

/**
 * Consumption for each calendar month (local time zone of the server).
 * Readings seldom fall on the 1st of a month, so the values come from linear interpolation.
 * A month that the readings cover only in part has complete = false.
 */
export function monthly(points: ReadingPoint[]): MonthConsumption[] {
  const series = cumulative(points);
  if (series.length < 2) return [];
  const first = new Date(series[0].t);
  const last = new Date(series[series.length - 1].t);
  const result: MonthConsumption[] = [];
  let y = first.getFullYear();
  let m = first.getMonth();
  while (
    y < last.getFullYear() ||
    (y === last.getFullYear() && m <= last.getMonth())
  ) {
    const start = new Date(y, m, 1).getTime();
    const end = new Date(y, m + 1, 1).getTime();
    const from = Math.max(start, series[0].t);
    const to = Math.min(end, series[series.length - 1].t);
    const a = cumulativeAt(series, from);
    const b = cumulativeAt(series, to);
    if (a !== null && b !== null && to > from) {
      result.push({
        year: y,
        month: m,
        consumption: round(b - a),
        complete: from === start && to === end,
      });
    }
    m += 1;
    if (m === 12) {
      m = 0;
      y += 1;
    }
  }
  return result;
}

/** Problems with a new value, compared with the readings next to it in time. */
export function checkNewValue(
  points: ReadingPoint[],
  candidate: ReadingPoint,
): "lower_than_previous" | "higher_than_next" | null {
  const sorted = sortByDate(points);
  const t = candidate.readAt.getTime();
  const prev = [...sorted].reverse().find((p) => p.readAt.getTime() < t);
  const next = sorted.find((p) => p.readAt.getTime() > t);
  const startValue =
    candidate.type === "replacement"
      ? (candidate.oldMeterFinalValue ?? candidate.value)
      : candidate.value;
  if (prev && startValue < prev.value) return "lower_than_previous";
  if (next && next.type !== "replacement" && next.value < candidate.value) {
    return "higher_than_next";
  }
  return null;
}

function round(n: number) {
  return Math.round(n * 10000) / 10000;
}
