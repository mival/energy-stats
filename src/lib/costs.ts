import {
  consumptionBetween,
  type MonthConsumption,
  type ReadingPoint,
} from "./consumption";

/** A price from a day. `validFrom` is an ISO date (YYYY-MM-DD). */
export type PriceRow = {
  validFrom: string;
  unitPrice: number;
  /** Price of one unit in the low tariff (NT). Null = the same as unitPrice. */
  unitPriceLow?: number | null;
  fixedPerMonth: number;
  /** True when the user is not sure about the price. */
  estimated?: boolean | null;
};

/** A monthly advance payment from a day. */
export type AdvanceRow = {
  validFrom: string;
  perMonth: number;
  /** True when the user is not sure about the amount. */
  estimated?: boolean | null;
};

/** ISO date of the first day of a month. `month` 0 = January. */
export function monthStart(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

/** The row that applies on a day: the newest row with validFrom <= day. */
export function activeAt<T extends { validFrom: string }>(
  rows: T[],
  day: string,
): T | undefined {
  let found: T | undefined;
  for (const row of rows) {
    if (row.validFrom <= day && (!found || row.validFrom > found.validFrom)) {
      found = row;
    }
  }
  return found;
}

/**
 * The price on a day. Before the first price, the earliest price applies as an estimate.
 * `assumed` is true for such an estimate and for a price that the user marked as not sure.
 */
export function priceAt<T extends PriceRow>(
  prices: T[],
  day: string,
): { price: T; assumed: boolean } | undefined {
  const active = activeAt(prices, day);
  if (active) return { price: active, assumed: Boolean(active.estimated) };
  let earliest: T | undefined;
  for (const p of prices) {
    if (!earliest || p.validFrom < earliest.validFrom) earliest = p;
  }
  return earliest ? { price: earliest, assumed: true } : undefined;
}

/** Cost of one month. The price at the start of the month applies to all of it. Null without any price. */
export function monthCost(
  year: number,
  month: number,
  consumption: number,
  prices: PriceRow[],
): number | null {
  const price = priceAt(prices, monthStart(year, month))?.price;
  if (!price) return null;
  return round2(consumption * price.unitPrice + price.fixedPerMonth);
}

export type MonthEstimate = {
  year: number;
  month: number;
  consumption: number;
  /** actual = a complete month, lastYear = same month one year before, average = the usual daily rate. */
  basis: "actual" | "lastYear" | "average";
};

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

/** The 12 months of a billing year that starts in `startMonth` (0 = January) of `startYear`. */
export function periodMonths(startYear: number, startMonth: number) {
  return Array.from({ length: 12 }, (_, i) => ({
    year: startYear + Math.floor((startMonth + i) / 12),
    month: (startMonth + i) % 12,
  }));
}

/** Start year of the billing year that contains `day`. */
export function periodStartYear(day: Date, startMonth: number): number {
  return day.getMonth() >= startMonth
    ? day.getFullYear()
    : day.getFullYear() - 1;
}

/** Name of a billing year: "2026" for a calendar year, else "2025/26". */
export function periodLabel(startYear: number, startMonth: number): string {
  if (startMonth === 0) return String(startYear);
  return `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/**
 * Consumption of each month of a billing year. Complete months use the real data.
 * Other months use the same month of the year before, else the average daily rate of the last 12 complete months.
 * Null when there is no data for an estimate.
 */
export function estimateYear(
  year: number,
  months: MonthConsumption[],
  startMonth = 0,
): MonthEstimate[] | null {
  const complete = months.filter((m) => m.complete);
  if (complete.length === 0) return null;
  const recent = complete.slice(-12);
  const recentDays = recent.reduce(
    (sum, m) => sum + daysInMonth(m.year, m.month),
    0,
  );
  const dailyRate =
    recent.reduce((sum, m) => sum + m.consumption, 0) / recentDays;
  const find = (y: number, m: number) =>
    complete.find((x) => x.year === y && x.month === m);
  const result: MonthEstimate[] = [];
  for (const { year: y, month } of periodMonths(year, startMonth)) {
    const actual = find(y, month);
    const before = find(y - 1, month);
    if (actual) {
      result.push({
        year: y,
        month,
        consumption: actual.consumption,
        basis: "actual",
      });
    } else if (before) {
      result.push({
        year: y,
        month,
        consumption: before.consumption,
        basis: "lastYear",
      });
    } else {
      result.push({
        year: y,
        month,
        consumption: round2(dailyRate * daysInMonth(y, month)),
        basis: "average",
      });
    }
  }
  return result;
}

export type YearBill = {
  /** Start year of the billing year. */
  year: number;
  /** First month of the billing year. 0 = January. */
  startMonth: number;
  /** Consumption estimate for the full year. */
  consumption: number;
  /** Cost estimate for the full year. Null when a month has no price. */
  cost: number | null;
  /** Advance payments for the full year. */
  advances: number;
  /** Advances minus cost: more than 0 = money back, less than 0 = extra payment. Null without a cost. */
  balance: number | null;
  /** Months with real data. 12 = the full year is known. */
  actualMonths: number;
  /** True when a month uses a price that is an estimate. */
  estimatedPrice: boolean;
  /** Months with an advance payment. Less than 12 = the advances of some months are not known. */
  advanceMonths: number;
  /** True when a month uses an advance payment that is an estimate. */
  estimatedAdvance: boolean;
};

/**
 * Consumption, cost and advance payments of a billing year, with an estimate for the months without data.
 * The billing year starts in `startMonth` (0 = January) of `year`.
 */
export function yearBill(
  year: number,
  months: MonthConsumption[],
  prices: PriceRow[],
  advances: AdvanceRow[],
  /** Months of the low tariff (NT) register of a two-tariff meter. Then `months` is the high tariff (VT). */
  monthsLow?: MonthConsumption[],
  startMonth = 0,
): YearBill | null {
  const estimate = estimateYear(year, months, startMonth);
  if (!estimate) return null;
  const estimateLow = monthsLow
    ? estimateYear(year, monthsLow, startMonth)
    : null;
  let cost: number | null = 0;
  let advanceSum = 0;
  let estimatedPrice = false;
  let advanceMonths = 0;
  let estimatedAdvance = false;
  for (const [i, m] of estimate.entries()) {
    const day = monthStart(m.year, m.month);
    const found = priceAt(prices, day);
    let c = monthCost(m.year, m.month, m.consumption, prices);
    if (found?.assumed) estimatedPrice = true;
    const low = estimateLow?.[i].consumption ?? 0;
    if (c !== null && low > 0) {
      const price = found?.price;
      c = round2(c + low * (price?.unitPriceLow ?? price?.unitPrice ?? 0));
    }
    cost = cost === null || c === null ? null : cost + c;
    const advance = activeAt(advances, day);
    if (advance) {
      advanceSum += advance.perMonth;
      advanceMonths++;
      if (advance.estimated) estimatedAdvance = true;
    }
  }
  const consumption = round2(
    estimate.reduce((sum, m) => sum + m.consumption, 0) +
      (estimateLow ?? []).reduce((sum, m) => sum + m.consumption, 0),
  );
  const total = cost === null ? null : round2(cost);
  return {
    year,
    startMonth,
    consumption,
    cost: total,
    advances: round2(advanceSum),
    balance: total === null ? null : round2(advanceSum - total),
    actualMonths: estimate.filter((m) => m.basis === "actual").length,
    estimatedPrice: total !== null && estimatedPrice,
    advanceMonths,
    estimatedAdvance,
  };
}

function localDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isoOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export type PeriodCost = {
  consumption: number;
  /** Null when the meter has no price. */
  cost: number | null;
  /** True when a part of the period uses a price that is an estimate. */
  estimatedPrice: boolean;
};

/**
 * Consumption and cost of a period from the readings, to compare with an invoice.
 * `from` and `to` are ISO days, both included. The fixed fees count for the part of each month.
 * `high` is the register (VT, or the only one). `low` is the NT register of a two-tariff meter.
 * Null when the readings do not cover the period.
 */
export function periodCost(
  from: string,
  to: string,
  high: ReadingPoint[],
  prices: PriceRow[],
  low?: ReadingPoint[],
): PeriodCost | null {
  const start = localDay(from);
  const end = localDay(to);
  end.setDate(end.getDate() + 1);
  if (end <= start) return null;
  let consumption = 0;
  let cost: number | null = 0;
  let estimatedPrice = false;
  let segStart = start;
  while (segStart < end) {
    const monthBegin = new Date(segStart.getFullYear(), segStart.getMonth(), 1);
    const monthEnd = new Date(
      segStart.getFullYear(),
      segStart.getMonth() + 1,
      1,
    );
    const segEnd = monthEnd < end ? monthEnd : end;
    const c = consumptionBetween(high, segStart, segEnd);
    if (c === null) return null;
    const cLow = low ? (consumptionBetween(low, segStart, segEnd) ?? 0) : 0;
    consumption += c + cLow;
    const found = priceAt(prices, isoOf(segStart));
    const price = found?.price;
    if (found?.assumed) estimatedPrice = true;
    if (!price || cost === null) {
      cost = null;
    } else {
      const part =
        (segEnd.getTime() - segStart.getTime()) /
        (monthEnd.getTime() - monthBegin.getTime());
      cost +=
        c * price.unitPrice +
        cLow * (price.unitPriceLow ?? price.unitPrice) +
        price.fixedPerMonth * part;
    }
    segStart = segEnd;
  }
  return {
    consumption: round2(consumption),
    cost: cost === null ? null : round2(cost),
    estimatedPrice: cost !== null && estimatedPrice,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
