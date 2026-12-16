import { describe, expect, it } from "vitest";
import type { MonthConsumption } from "./consumption";
import {
  activeAt,
  estimateYear,
  monthCost,
  periodCost,
  periodLabel,
  periodStartYear,
  yearBill,
} from "./costs";

const m = (
  year: number,
  month: number,
  consumption: number,
  complete = true,
): MonthConsumption => ({ year, month, consumption, complete });

const fullYear = (year: number, perMonth: number) =>
  Array.from({ length: 12 }, (_, i) => m(year, i, perMonth));

describe("activeAt", () => {
  const rows = [
    { validFrom: "2026-01-01", v: 1 },
    { validFrom: "2026-07-01", v: 2 },
  ];
  it("takes the newest row that started on or before the day", () => {
    expect(activeAt(rows, "2026-06-30")?.v).toBe(1);
    expect(activeAt(rows, "2026-07-01")?.v).toBe(2);
    expect(activeAt(rows, "2025-12-31")).toBeUndefined();
  });
});

describe("monthCost", () => {
  it("adds the unit price and the fixed fee", () => {
    const prices = [
      { validFrom: "2026-01-01", unitPrice: 5, fixedPerMonth: 150 },
    ];
    expect(monthCost(2026, 2, 100, prices)).toBe(650);
    // Before the first price, the earliest price applies as an estimate.
    expect(monthCost(2025, 11, 100, prices)).toBe(650);
    expect(monthCost(2025, 11, 100, [])).toBeNull();
  });
});

describe("estimateYear", () => {
  it("uses real months, then last year, then the average", () => {
    const months = [
      ...fullYear(2025, 100).slice(0, 6),
      m(2026, 0, 120),
      m(2026, 1, 30, false),
    ];
    const est = estimateYear(2026, months);
    expect(est?.[0]).toMatchObject({
      month: 0,
      consumption: 120,
      basis: "actual",
    });
    expect(est?.[1]).toMatchObject({
      month: 1,
      consumption: 100,
      basis: "lastYear",
    });
    expect(est?.[11].basis).toBe("average");
  });

  it("returns null without complete months", () => {
    expect(estimateYear(2026, [m(2026, 0, 5, false)])).toBeNull();
  });
});

describe("yearBill", () => {
  it("compares the cost with the advance payments", () => {
    const prices = [
      { validFrom: "2025-01-01", unitPrice: 2, fixedPerMonth: 100 },
    ];
    const advances = [
      { validFrom: "2025-01-01", perMonth: 250 },
      { validFrom: "2025-07-01", perMonth: 400 },
    ];
    const bill = yearBill(2025, fullYear(2025, 100), prices, advances);
    expect(bill).toMatchObject({
      year: 2025,
      consumption: 1200,
      cost: 3600,
      advances: 3900,
      balance: 300,
      actualMonths: 12,
      estimatedPrice: false,
    });
  });

  it("uses the earliest price before the first price, as an estimate", () => {
    const prices = [
      { validFrom: "2025-06-01", unitPrice: 2, fixedPerMonth: 0 },
    ];
    const bill = yearBill(2025, fullYear(2025, 100), prices, []);
    expect(bill?.cost).toBe(12 * 200);
    expect(bill?.estimatedPrice).toBe(true);
  });

  it("has no cost without any price", () => {
    const bill = yearBill(2025, fullYear(2025, 100), [], []);
    expect(bill?.cost).toBeNull();
    expect(bill?.balance).toBeNull();
    expect(bill?.estimatedPrice).toBe(false);
  });

  it("counts the months with an advance payment", () => {
    const prices = [
      { validFrom: "2025-01-01", unitPrice: 1, fixedPerMonth: 0 },
    ];
    const advances = [
      { validFrom: "2025-09-15", perMonth: 100, estimated: true },
    ];
    const bill = yearBill(2025, fullYear(2025, 100), prices, advances);
    // The advance from 15 September applies from October.
    expect(bill?.advanceMonths).toBe(3);
    expect(bill?.advances).toBe(300);
    expect(bill?.estimatedAdvance).toBe(true);
    expect(bill?.estimatedPrice).toBe(false);
  });
});

describe("yearBill with two tariffs", () => {
  it("uses the low tariff price for the NT register", () => {
    const prices = [
      {
        validFrom: "2025-01-01",
        unitPrice: 4,
        unitPriceLow: 2,
        fixedPerMonth: 0,
      },
    ];
    const bill = yearBill(
      2025,
      fullYear(2025, 50),
      prices,
      [],
      fullYear(2025, 100),
    );
    expect(bill?.consumption).toBe(1800);
    expect(bill?.cost).toBe(12 * (50 * 4 + 100 * 2));
  });
});

describe("billing year", () => {
  it("names and finds the billing year", () => {
    expect(periodLabel(2025, 0)).toBe("2025");
    expect(periodLabel(2025, 6)).toBe("2025/26");
    expect(periodStartYear(new Date(2026, 2, 5), 6)).toBe(2025);
    expect(periodStartYear(new Date(2026, 8, 5), 6)).toBe(2026);
  });
  it("bills the months from the start month", () => {
    const prices = [
      { validFrom: "2024-01-01", unitPrice: 1, fixedPerMonth: 0 },
    ];
    const months = [...fullYear(2025, 10), ...fullYear(2026, 20)];
    const bill = yearBill(2025, months, prices, [], undefined, 6);
    // July to December 2025 (6 × 10) and January to June 2026 (6 × 20).
    expect(bill?.consumption).toBe(180);
    expect(bill?.actualMonths).toBe(12);
    expect(bill?.startMonth).toBe(6);
  });
});

describe("periodCost", () => {
  const point = (iso: string, value: number) => ({
    readAt: new Date(`${iso}T00:00:00`),
    value,
    type: "regular" as const,
    oldMeterFinalValue: null,
  });
  const readings = [point("2026-01-01", 0), point("2026-03-01", 590)];
  const prices = [
    { validFrom: "2026-01-01", unitPrice: 2, fixedPerMonth: 100 },
  ];

  it("counts consumption and full months of fixed fees", () => {
    // January 310 + February 280 = 590 units.
    expect(periodCost("2026-01-01", "2026-02-28", readings, prices)).toEqual({
      consumption: 590,
      cost: 590 * 2 + 200,
      estimatedPrice: false,
    });
  });

  it("counts a part of a month", () => {
    // 1 to 15 January = 15 days of 31.
    const r = periodCost("2026-01-01", "2026-01-15", readings, prices);
    expect(r?.consumption).toBe(150);
    expect(r?.cost).toBeCloseTo(300 + (100 * 15) / 31, 1);
  });

  it("returns null outside the readings", () => {
    expect(periodCost("2025-12-01", "2026-01-31", readings, prices)).toBeNull();
  });

  it("returns a null cost without a price", () => {
    const r = periodCost("2026-01-01", "2026-01-31", readings, []);
    expect(r).toEqual({ consumption: 310, cost: null, estimatedPrice: false });
  });

  it("prices the NT register apart", () => {
    const low = [point("2026-01-01", 0), point("2026-03-01", 59)];
    const r = periodCost(
      "2026-01-01",
      "2026-01-31",
      readings,
      [{ ...prices[0], unitPriceLow: 1 }],
      low,
    );
    expect(r).toMatchObject({ consumption: 341, cost: 310 * 2 + 31 + 100 });
  });
});
