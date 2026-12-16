import { describe, expect, it } from "vitest";
import { compareWithHass } from "./hass";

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
