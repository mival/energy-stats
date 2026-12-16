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
