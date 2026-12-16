import { describe, expect, it } from "vitest";
import type { MonthConsumption } from "./consumption";
import {
  degreeDays,
  fitHeating,
  type MonthDegreeDays,
  monthlyDegreeDays,
  normalizeYears,
} from "./weather";

describe("degreeDays", () => {
  it("counts only heating days", () => {
    expect(degreeDays(5)).toBe(15);
    expect(degreeDays(12.9)).toBeCloseTo(7.1);
    expect(degreeDays(13)).toBe(0);
  });
});

describe("monthlyDegreeDays", () => {
  it("sums days and marks complete months", () => {
    const days = Array.from({ length: 31 }, (_, i) => ({
      day: `2026-01-${String(i + 1).padStart(2, "0")}`,
      tempMean: 0,
    }));
    days.push({ day: "2026-02-01", tempMean: 10 });
    const result = monthlyDegreeDays(days);
    expect(result[0]).toEqual({
      year: 2026,
      month: 0,
      degreeDays: 620,
      complete: true,
    });
    expect(result[1].complete).toBe(false);
  });
});

// Synthetic data: 2 m³ a day for hot water and 0.5 m³ for each degree day.
const hddOf = [600, 500, 400, 250, 100, 0, 0, 0, 80, 250, 400, 550];
function year(y: number, scale: number) {
  const weather: MonthDegreeDays[] = hddOf.map((h, month) => ({
    year: y,
    month,
    degreeDays: h * scale,
    complete: true,
  }));
  const months: MonthConsumption[] = weather.map((w) => ({
    year: y,
    month: w.month,
    consumption: 2 * new Date(y, w.month + 1, 0).getDate() + 0.5 * w.degreeDays,
    complete: true,
  }));
  return { weather, months };
}

describe("fitHeating and normalizeYears", () => {
  const cold = year(2024, 1.2);
  const mild = year(2025, 0.8);
  const weather = [...cold.weather, ...mild.weather];
  const months = [...cold.months, ...mild.months];

  it("finds the base load and the heating part", () => {
    const model = fitHeating(months, weather);
    expect(model?.basePerDay).toBeCloseTo(2, 5);
    expect(model?.perDegreeDay).toBeCloseTo(0.5, 5);
  });

  it("gives the same normalized value for a cold and a mild year", () => {
    const model = fitHeating(months, weather);
    if (!model) throw new Error("no model");
    const { years, averageDegreeDays } = normalizeYears(months, weather, model);
    expect(averageDegreeDays).toBe(3130);
    expect(years[0].consumption).toBeLessThan(years[1].consumption);
    // 2024 has one day more (leap year), so 2 m³ more base load.
    expect(years[1].normalized - years[0].normalized).toBeCloseTo(2, 5);
  });

  it("needs at least 6 months", () => {
    expect(fitHeating(months.slice(0, 5), weather)).toBeNull();
  });
});
