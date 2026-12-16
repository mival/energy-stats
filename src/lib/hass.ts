// Comparison of the meter readings with Home Assistant statistics. Pure functions.
import type { MonthConsumption } from "./consumption";

/** Change of an entity in one month, in the unit of the entity. */
export type HassMonth = { year: number; month: number; change: number };

export type HassComparison = {
  year: number;
  /** 0 = January */
  month: number;
  /** Consumption from the readings, in the unit of the meter. Null when the readings do not cover the month. */
  meter: number | null;
  /** Consumption from Home Assistant, changed to the unit of the meter. */
  hass: number;
  /** (hass - meter) / meter in percent. Null without a meter value or when it is 0. */
  differencePercent: number | null;
  /** False when the readings cover only a part of the month. */
  complete: boolean;
};

/** Change of an entity in one hour. `start` in milliseconds. */
export type HassHour = { start: number; change: number };

export type HassMonths = {
  months: HassMonth[];
  /** Number of hours that the filter dropped as false jumps. */
  dropped: number;
  /** Sum of the dropped changes, in the unit of the entity. */
  droppedTotal: number;
};

// A false jump is an hour with a change above this multiple of the 99th percentile.
const SPIKE_FACTOR = 10;
// Do not filter with fewer hours: the percentile is not reliable.
const MIN_HOURS = 48;

/**
 * Adds the hourly changes into calendar months (local time).
 * It drops negative changes and false jumps, for example a cloud sensor that sends a wrong total.
 */
export function monthsFromHours(hours: HassHour[]): HassMonths {
  const positive = hours
    .map((h) => h.change)
    .filter((c) => c > 0)
    .sort((a, b) => a - b);
  const limit =
    positive.length >= MIN_HOURS
      ? positive[Math.floor((positive.length - 1) * 0.99)] * SPIKE_FACTOR
      : Number.POSITIVE_INFINITY;
  const byMonth = new Map<string, HassMonth>();
  let dropped = 0;
  let droppedTotal = 0;
  for (const h of hours) {
    if (h.change < 0 || h.change > limit) {
      dropped++;
      droppedTotal += h.change;
      continue;
    }
    const d = new Date(h.start);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const m = byMonth.get(key) ?? {
      year: d.getFullYear(),
      month: d.getMonth(),
      change: 0,
    };
    m.change += h.change;
    byMonth.set(key, m);
  }
  return {
    months: [...byMonth.values()],
    dropped,
    droppedTotal: Math.round(droppedTotal * 1000) / 1000,
  };
}

/**
 * Puts each Home Assistant month next to the consumption from the readings.
 * `factor` = units of the entity for one unit of the meter (for example 10.75 kWh for 1 m³).
 * Newest month first.
 */
export function compareWithHass(
  months: MonthConsumption[],
  hass: HassMonth[],
  factor: number,
): HassComparison[] {
  return hass
    .map((h) => {
      const m = months.find((x) => x.year === h.year && x.month === h.month);
      const value = round(h.change / (factor > 0 ? factor : 1));
      const meter = m ? m.consumption : null;
      return {
        year: h.year,
        month: h.month,
        meter,
        hass: value,
        differencePercent:
          meter !== null && meter !== 0
            ? Math.round(((value - meter) / meter) * 1000) / 10
            : null,
        complete: m?.complete ?? false,
      };
    })
    .sort((a, b) => b.year - a.year || b.month - a.month);
}

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}
