import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";

describe("parseCsv", () => {
  it("reads rows with a header, a semicolon and a decimal comma", () => {
    const rows = parseCsv(
      "datum;stav;poznámka\n2026-01-31;1234,5;zima\n15.2.2026;1300;\n",
    );
    expect(rows).toHaveLength(2);
    expect(rows?.[0]).toMatchObject({ value: 1234.5, note: "zima" });
    expect(rows?.[1].readAt.getMonth()).toBe(1);
  });

  it("returns null for a row that is not valid", () => {
    expect(parseCsv("2026-01-01,10\nnot a date,20")).toBeNull();
  });

  it("reads its own export", () => {
    const csv = toCsv([
      {
        readAt: new Date(2026, 0, 2, 8, 30),
        value: 10.5,
        type: "regular",
        oldMeterFinalValue: null,
        source: "manual",
        note: 'a "b"; c',
      },
    ]);
    const rows = parseCsv(csv);
    expect(rows?.[0]).toMatchObject({ value: 10.5, note: 'a "b"; c' });
  });
});
