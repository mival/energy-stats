import { describe, expect, it } from "vitest";
import { compareWithHass, monthsFromHours } from "./hass";

describe("compareWithHass", () => {
  it("changes the unit and calculates the difference", () => {
    const months = [
      { year: 2026, month: 9, consumption: 100, complete: true },
      { year: 2026, month: 10, consumption: 50, complete: false },
    ];
    const hass = [
      { year: 2026, month: 9, change: 1128.75 },
      { year: 2026, month: 10, change: 537.5 },
      { year: 2026, month: 11, change: 107.5 },
    ];
    const rows = compareWithHass(months, hass, 10.75);
    expect(rows.map((r) => r.month)).toEqual([11, 10, 9]);
    expect(rows[2]).toEqual({
      year: 2026,
      month: 9,
      meter: 100,
      hass: 105,
      differencePercent: 5,
      complete: true,
    });
    expect(rows[1].complete).toBe(false);
    expect(rows[0]).toMatchObject({
      meter: null,
      hass: 10,
      differencePercent: null,
    });
  });
});

describe("monthsFromHours", () => {
  it("adds hours into months and drops false jumps", () => {
    const hours = [];
    const start = new Date(2026, 10, 20).getTime();
    for (let i = 0; i < 24 * 20; i++) {
      hours.push({ start: start + i * 3_600_000, change: 1 + (i % 5) });
    }
    hours.push({ start: new Date(2026, 11, 7, 16).getTime(), change: 14394.8 });
    hours.push({ start: new Date(2026, 11, 8, 1).getTime(), change: -3 });
    const result = monthsFromHours(hours);
    expect(result.dropped).toBe(2);
    expect(result.droppedTotal).toBeCloseTo(14391.8);
    const total = result.months.reduce((s, m) => s + m.change, 0);
    expect(total).toBe(24 * 20 * 3);
    expect(result.months.map((m) => m.month).sort()).toEqual([10, 11]);
  });

  it("does not filter a short series", () => {
    const result = monthsFromHours([
      { start: new Date(2026, 0, 1).getTime(), change: 1 },
      { start: new Date(2026, 0, 2).getTime(), change: 500 },
    ]);
    expect(result).toEqual({
      months: [{ year: 2026, month: 0, change: 501 }],
      dropped: 0,
      droppedTotal: 0,
    });
  });
});
