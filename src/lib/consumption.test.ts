import { describe, expect, it } from "vitest";
import {
  checkNewValue,
  daysUntilReading,
  intervals,
  lastCompleteMonths,
  lowRegister,
  monthly,
  needsReminder,
  type ReadingPoint,
  totalRegister,
  yearOverYear,
} from "./consumption";

const r = (
  date: string,
  value: number,
  extra: Partial<ReadingPoint> = {},
): ReadingPoint => ({
  readAt: new Date(`${date}T00:00:00`),
  value,
  type: "regular",
  oldMeterFinalValue: null,
  ...extra,
});

describe("intervals", () => {
  it("calculates the consumption and the daily average", () => {
    const list = intervals([r("2026-01-11", 150), r("2026-01-01", 100)]);
    expect(list).toHaveLength(1);
    expect(list[0].consumption).toBe(50);
    expect(list[0].days).toBeCloseTo(10);
    expect(list[0].perDay).toBeCloseTo(5);
  });

  it("uses the final value of the old meter for a replacement", () => {
    const list = intervals([
      r("2026-01-01", 900),
      r("2026-01-11", 3, { type: "replacement", oldMeterFinalValue: 950 }),
      r("2026-01-21", 23),
    ]);
    expect(list.map((i) => i.consumption)).toEqual([50, 20]);
  });
});

describe("monthly", () => {
  it("splits an interval over two months by linear interpolation", () => {
    // 31 days, 1 unit for each day. 16 days in January (16th to 1st), 15 days in February.
    const months = monthly([r("2026-01-16", 0), r("2026-02-16", 31)]);
    expect(months).toHaveLength(2);
    expect(months[0]).toMatchObject({ year: 2026, month: 0, complete: false });
    expect(months[0].consumption).toBeCloseTo(16, 0);
    expect(months[1].consumption).toBeCloseTo(15, 0);
  });

  it("marks a month as complete when readings cover all of it", () => {
    const months = monthly([r("2025-12-20", 0), r("2026-02-10", 52)]);
    const jan = months.find((m) => m.month === 0);
    expect(jan?.complete).toBe(true);
    expect(jan?.consumption).toBeCloseTo(31, 0);
  });

  it("returns nothing for fewer than two readings", () => {
    expect(monthly([r("2026-01-01", 1)])).toEqual([]);
  });
});

describe("checkNewValue", () => {
  const points = [r("2026-01-01", 100), r("2026-03-01", 300)];

  it("accepts a value between its neighbours", () => {
    expect(checkNewValue(points, r("2026-02-01", 200))).toBeNull();
  });

  it("finds a value lower than the previous reading", () => {
    expect(checkNewValue(points, r("2026-02-01", 50))).toBe(
      "lower_than_previous",
    );
  });

  it("finds a value higher than the next reading", () => {
    expect(checkNewValue(points, r("2026-02-01", 400))).toBe(
      "higher_than_next",
    );
  });

  it("accepts a low value for a meter replacement", () => {
    const candidate = r("2026-04-01", 2, {
      type: "replacement",
      oldMeterFinalValue: 350,
    });
    expect(checkNewValue(points, candidate)).toBeNull();
  });

  it("finds a value much higher than usual", () => {
    const history = [
      r("2026-01-01", 0),
      r("2026-01-11", 100),
      r("2026-01-21", 200),
      r("2026-01-31", 300),
    ];
    // Usual: 10 units each day. 9 days with 1000 units is about 100 each day.
    expect(checkNewValue(history, r("2026-02-09", 1300))).toBe(
      "much_higher_than_usual",
    );
    expect(checkNewValue(history, r("2026-02-09", 420))).toBeNull();
  });

  it("does not compare with the usual value when the history is short", () => {
    const history = [r("2026-01-01", 0), r("2026-01-11", 100)];
    expect(checkNewValue(history, r("2026-01-12", 5000))).toBeNull();
  });
});

describe("yearOverYear", () => {
  const m = (
    year: number,
    month: number,
    consumption: number,
    complete = true,
  ) => ({
    year,
    month,
    consumption,
    complete,
  });

  it("compares the last complete month with the same month a year before", () => {
    const result = yearOverYear([
      m(2025, 10, 100),
      m(2026, 9, 80),
      m(2026, 10, 110),
      m(2026, 11, 5, false),
    ]);
    expect(result).toMatchObject({
      year: 2026,
      month: 10,
      current: 110,
      previous: 100,
    });
    expect(result?.change).toBeCloseTo(0.1);
  });

  it("returns null without the month of last year", () => {
    expect(yearOverYear([m(2026, 9, 80), m(2026, 10, 110)])).toBeNull();
  });

  it("keeps only complete months for the trend", () => {
    const months = [
      m(2026, 1, 1, false),
      ...Array.from({ length: 13 }, (_, i) =>
        m(2025 + Math.floor(i / 12), i % 12, i),
      ),
    ];
    expect(lastCompleteMonths(months)).toHaveLength(12);
    expect(lastCompleteMonths(months)[0].consumption).toBe(1);
  });
});

describe("daysUntilReading", () => {
  const now = new Date("2026-12-16T12:00:00");
  it("counts the days to the next reading", () => {
    expect(daysUntilReading(new Date("2026-12-01T08:00:00"), 30, now)).toBe(15);
  });
  it("is due on the day of the interval and after it", () => {
    expect(daysUntilReading(new Date("2026-11-16T08:00:00"), 30, now)).toBe(0);
    expect(
      daysUntilReading(new Date("2026-11-01T08:00:00"), 30, now),
    ).toBeLessThan(0);
  });
  it("is due without readings and off with interval 0", () => {
    expect(daysUntilReading(null, 30, now)).toBe(0);
    expect(daysUntilReading(null, 0, now)).toBeNull();
  });
});

describe("two-tariff registers", () => {
  const points = [
    r("2026-01-01", 100, { valueLow: 50 }),
    r("2026-02-01", 130, { valueLow: 90 }),
  ];
  it("adds VT and NT for the consumption", () => {
    expect(intervals(totalRegister(points))[0].consumption).toBe(70);
  });
  it("keeps the NT register alone", () => {
    expect(intervals(lowRegister(points))[0].consumption).toBe(40);
    expect(lowRegister([r("2026-01-01", 1)])).toEqual([]);
  });
  it("adds the final values of an old meter", () => {
    const replaced = r("2026-03-01", 2, {
      valueLow: 1,
      type: "replacement",
      oldMeterFinalValue: 160,
      oldMeterFinalValueLow: 120,
    });
    expect(intervals(totalRegister([...points, replaced]))[1].consumption).toBe(
      60,
    );
  });
});

describe("needsReminder", () => {
  const now = new Date("2026-12-16T12:00:00");
  const old = new Date("2026-10-01T08:00:00");
  it("is false when the reading is not due or reminders are off", () => {
    expect(needsReminder(new Date("2026-12-10T08:00:00"), 30, null, now)).toBe(
      false,
    );
    expect(needsReminder(old, 0, null, now)).toBe(false);
  });
  it("sends once, then again after a week", () => {
    expect(needsReminder(old, 30, null, now)).toBe(true);
    expect(needsReminder(old, 30, new Date("2026-12-14T08:00:00"), now)).toBe(
      false,
    );
    expect(needsReminder(old, 30, new Date("2026-12-08T08:00:00"), now)).toBe(
      true,
    );
  });
  it("sends again for a new due period after a new reading", () => {
    const sent = new Date("2026-09-20T08:00:00");
    expect(needsReminder(old, 30, sent, now)).toBe(true);
  });
});
