// Weather normalization of heating consumption. Pure functions, no network or database access.
import type { MonthConsumption } from "./consumption";

/** Indoor temperature for the heating degree days, in °C. */
export const INDOOR_TEMP = 20;
/** The heating runs on days with a mean outdoor temperature below this value, in °C. */
export const HEATING_LIMIT = 13;

export type WeatherDay = { day: string; tempMean: number };

/** Heating degree days of one day: INDOOR_TEMP − mean, on heating days only. */
export function degreeDays(tempMean: number): number {
  return tempMean < HEATING_LIMIT ? INDOOR_TEMP - tempMean : 0;
}

export type MonthDegreeDays = {
  year: number;
  /** 0 = January */
  month: number;
  degreeDays: number;
  /** True when each day of the month has a temperature. */
  complete: boolean;
};

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

/** Sums the degree days of each month. `day` is an ISO date (YYYY-MM-DD). */
export function monthlyDegreeDays(days: WeatherDay[]): MonthDegreeDays[] {
  const map = new Map<string, { sum: number; count: number }>();
  for (const d of days) {
    const key = d.day.slice(0, 7);
    const entry = map.get(key) ?? { sum: 0, count: 0 };
    entry.sum += degreeDays(d.tempMean);
    entry.count++;
    map.set(key, entry);
  }
  return [...map.entries()]
    .map(([key, v]) => {
      const year = Number(key.slice(0, 4));
      const month = Number(key.slice(5, 7)) - 1;
      return {
        year,
        month,
        degreeDays: Math.round(v.sum * 10) / 10,
        complete: v.count === daysInMonth(year, month),
      };
    })
    .sort((a, b) => a.year - b.year || a.month - b.month);
}

export type HeatingModel = {
  /** Consumption per day without heating (hot water, cooking). */
  basePerDay: number;
  /** Consumption per heating degree day. */
  perDegreeDay: number;
  /** Number of months in the fit. */
  months: number;
};

/**
 * Fits consumption = basePerDay × days + perDegreeDay × degree days (least squares, no intercept).
 * It uses complete months with weather data. Null with less than 6 months or without a heating signal.
 */
export function fitHeating(
  months: MonthConsumption[],
  weather: MonthDegreeDays[],
): HeatingModel | null {
  const hdd = new Map(
    weather.filter((w) => w.complete).map((w) => [`${w.year}-${w.month}`, w]),
  );
  let sdd = 0;
  let sdh = 0;
  let shh = 0;
  let sdy = 0;
  let shy = 0;
  let n = 0;
  for (const m of months) {
    const w = hdd.get(`${m.year}-${m.month}`);
    if (!m.complete || !w) continue;
    const d = daysInMonth(m.year, m.month);
    const h = w.degreeDays;
    sdd += d * d;
    sdh += d * h;
    shh += h * h;
    sdy += d * m.consumption;
    shy += h * m.consumption;
    n++;
  }
  const det = sdd * shh - sdh * sdh;
  if (n < 6 || Math.abs(det) < 1e-9) return null;
  const basePerDay = (sdy * shh - shy * sdh) / det;
  const perDegreeDay = (shy * sdd - sdy * sdh) / det;
  if (perDegreeDay <= 0) return null;
  return { basePerDay, perDegreeDay, months: n };
}

export type NormalizedYear = {
  year: number;
  consumption: number;
  degreeDays: number;
  /** Consumption with the degree days of an average year. */
  normalized: number;
};

/**
 * Consumption of each full year with weather data, and the same consumption for an average winter.
 * The average is the mean degree days of all full years in `weather`.
 */
export function normalizeYears(
  months: MonthConsumption[],
  weather: MonthDegreeDays[],
  model: HeatingModel,
  /** First month of the billing year. 0 = January. `year` in the result is the start year. */
  startMonth = 0,
): { years: NormalizedYear[]; averageDegreeDays: number } {
  const period = (m: { year: number; month: number }) =>
    m.month >= startMonth ? m.year : m.year - 1;
  const byYear = new Map<number, MonthDegreeDays[]>();
  for (const w of weather) {
    if (!w.complete) continue;
    byYear.set(period(w), [...(byYear.get(period(w)) ?? []), w]);
  }
  const fullWeather = [...byYear.entries()].filter(([, l]) => l.length === 12);
  if (fullWeather.length === 0) return { years: [], averageDegreeDays: 0 };
  const yearDegreeDays = new Map(
    fullWeather.map(([y, l]) => [y, l.reduce((s, w) => s + w.degreeDays, 0)]),
  );
  const average =
    [...yearDegreeDays.values()].reduce((s, v) => s + v, 0) /
    yearDegreeDays.size;

  const years: NormalizedYear[] = [];
  for (const [year, hdd] of yearDegreeDays) {
    const list = months.filter((m) => period(m) === year && m.complete);
    if (list.length !== 12) continue;
    const consumption = list.reduce((s, m) => s + m.consumption, 0);
    years.push({
      year,
      consumption: round1(consumption),
      degreeDays: Math.round(hdd),
      normalized: round1(consumption - model.perDegreeDay * (hdd - average)),
    });
  }
  years.sort((a, b) => b.year - a.year);
  return { years, averageDegreeDays: Math.round(average) };
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}
