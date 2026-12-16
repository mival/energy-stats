// Consumption calculations from meter readings. Pure functions, no database access.

export type ReadingPoint = {
  readAt: Date;
  value: number;
  type: "regular" | "replacement";
  oldMeterFinalValue: number | null;
  /** Low tariff (NT) register of a two-tariff meter. Then "value" is the high tariff (VT). */
  valueLow?: number | null;
  oldMeterFinalValueLow?: number | null;
};

/** The high tariff (VT) register only. For a one-tariff meter it is the same as the input. */
export function highRegister(points: ReadingPoint[]): ReadingPoint[] {
  return points.map(({ readAt, value, type, oldMeterFinalValue }) => ({
    readAt,
    value,
    type,
    oldMeterFinalValue,
  }));
}

/** The low tariff (NT) register. Readings without an NT value are not in it. */
export function lowRegister(points: ReadingPoint[]): ReadingPoint[] {
  return points
    .filter((p) => p.valueLow !== null && p.valueLow !== undefined)
    .map((p) => ({
      readAt: p.readAt,
      value: p.valueLow ?? 0,
      type: p.type,
      oldMeterFinalValue:
        p.type === "replacement" ? (p.oldMeterFinalValueLow ?? null) : null,
    }));
}

/**
 * VT + NT as one register. All consumption values (intervals, months, trend) use it.
 * For a one-tariff meter it is the same as the input.
 */
export function totalRegister(points: ReadingPoint[]): ReadingPoint[] {
  return points.map((p) => ({
    readAt: p.readAt,
    value: p.value + (p.valueLow ?? 0),
    type: p.type,
    oldMeterFinalValue:
      p.oldMeterFinalValue === null
        ? null
        : p.oldMeterFinalValue + (p.oldMeterFinalValueLow ?? 0),
  }));
}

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

/** Consumption from `from` to `to`, with linear interpolation. Null when the readings do not cover the time. */
export function consumptionBetween(
  points: ReadingPoint[],
  from: Date,
  to: Date,
): number | null {
  const series = cumulative(points);
  const a = cumulativeAt(series, from.getTime());
  const b = cumulativeAt(series, to.getTime());
  return a === null || b === null ? null : round(b - a);
}

/** The last `count` complete months, oldest first. */
export function lastCompleteMonths(
  months: MonthConsumption[],
  count = 12,
): MonthConsumption[] {
  return months.filter((m) => m.complete).slice(-count);
}

export type YearChange = {
  year: number;
  month: number;
  current: number;
  previous: number;
  /** Relative change: 0.1 = 10 % more than the same month last year. */
  change: number;
};

/** Compares the last complete month with the same month one year before. */
export function yearOverYear(months: MonthConsumption[]): YearChange | null {
  const complete = months.filter((m) => m.complete);
  const last = complete.at(-1);
  if (!last) return null;
  const before = complete.find(
    (m) => m.year === last.year - 1 && m.month === last.month,
  );
  if (!before || before.consumption <= 0) return null;
  return {
    year: last.year,
    month: last.month,
    current: last.consumption,
    previous: before.consumption,
    change: last.consumption / before.consumption - 1,
  };
}

/**
 * Days until the next reading. 0 or less = the reading is due.
 * Null when reminders are off (interval 0). A meter without readings is due now.
 */
export function daysUntilReading(
  lastReadAt: Date | null,
  intervalDays: number,
  now: Date,
): number | null {
  if (intervalDays <= 0) return null;
  if (!lastReadAt) return 0;
  const days = Math.floor((now.getTime() - lastReadAt.getTime()) / DAY_MS);
  return intervalDays - days;
}

/** Days between two emails about the same due reading. */
export const REMINDER_REPEAT_DAYS = 7;

/**
 * True when the app sends an email about the meter now.
 * The reading must be due. The last email must be from before the last reading, or older than REMINDER_REPEAT_DAYS.
 */
export function needsReminder(
  lastReadAt: Date | null,
  intervalDays: number,
  reminderSentAt: Date | null,
  now: Date,
): boolean {
  const due = daysUntilReading(lastReadAt, intervalDays, now);
  if (due === null || due > 0) return false;
  if (!reminderSentAt) return true;
  if (lastReadAt && reminderSentAt < lastReadAt) return true;
  return (
    now.getTime() - reminderSentAt.getTime() >= REMINDER_REPEAT_DAYS * DAY_MS
  );
}

export type ValueProblem =
  "lower_than_previous" | "higher_than_next" | "much_higher_than_usual";

/** How many times the usual daily consumption a new interval can have before a warning. */
const UNUSUAL_FACTOR = 4;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Problems with a new value, compared with the readings next to it in time. */
export function checkNewValue(
  points: ReadingPoint[],
  candidate: ReadingPoint,
): ValueProblem | null {
  const sorted = sortByDate(points);
  const t = candidate.readAt.getTime();
  const before = sorted.filter((p) => p.readAt.getTime() < t);
  const prev = before.at(-1);
  const next = sorted.find((p) => p.readAt.getTime() > t);
  const endValue =
    candidate.type === "replacement"
      ? (candidate.oldMeterFinalValue ?? candidate.value)
      : candidate.value;
  if (prev && endValue < prev.value) return "lower_than_previous";
  if (next && next.type !== "replacement" && next.value < candidate.value) {
    return "higher_than_next";
  }
  if (prev) {
    // Compare the daily consumption with the median of the last 12 intervals.
    const rates = intervals(before)
      .slice(-12)
      .filter((i) => i.days >= 1)
      .map((i) => i.perDay);
    const days = (t - prev.readAt.getTime()) / DAY_MS;
    if (rates.length >= 3 && days > 0) {
      const usual = median(rates);
      const rate = (endValue - prev.value) / days;
      if (usual > 0 && rate > usual * UNUSUAL_FACTOR)
        return "much_higher_than_usual";
    }
  }
  return null;
}

function round(n: number) {
  return Math.round(n * 10000) / 10000;
}

/** Checks a new reading on each register: VT (or the only one) and NT. */
export function checkNewReading(
  existing: ReadingPoint[],
  point: ReadingPoint,
): ValueProblem | null {
  const high = checkNewValue(highRegister(existing), highRegister([point])[0]);
  if (high) return high;
  const low = lowRegister([point])[0];
  return low ? checkNewValue(lowRegister(existing), low) : null;
}
