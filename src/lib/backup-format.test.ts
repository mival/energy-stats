import { describe, expect, it } from "vitest";
import { parseBackup } from "./backup-format";

const backup = {
  app: "energy-stats",
  version: 1,
  exportedAt: "2026-12-16T10:00:00.000Z",
  places: [
    {
      name: "Home",
      address: null,
      currency: "CZK",
      readingIntervalDays: 30,
      meters: [
        {
          name: "Electricity",
          kind: "electricity",
          unit: "kWh",
          readings: [
            {
              readAt: "2026-01-01T10:00:00.000Z",
              value: 10,
              type: "regular",
              source: "manual",
              photo: { contentType: "image/png", data: "iVBORw==" },
            },
          ],
          prices: [{ validFrom: "2026-01-01", unitPrice: 5, fixedPerMonth: 0 }],
        },
      ],
    },
  ],
};

describe("parseBackup", () => {
  it("reads a backup and sets the defaults", () => {
    const result = parseBackup(JSON.stringify(backup));
    const meter = result?.places[0].meters[0];
    expect(meter?.billingStartMonth).toBe(1);
    expect(meter?.dualTariff).toBe(false);
    expect(meter?.readings[0].photo?.contentType).toBe("image/png");
  });

  it("refuses a file that is not a backup", () => {
    expect(parseBackup("not json")).toBeNull();
    expect(parseBackup(JSON.stringify({ ...backup, app: "x" }))).toBeNull();
    expect(parseBackup(JSON.stringify({ ...backup, version: 2 }))).toBeNull();
  });

  it("refuses a negative value and an SVG photo", () => {
    const bad = structuredClone(backup);
    bad.places[0].meters[0].readings[0].value = -1;
    expect(parseBackup(JSON.stringify(bad))).toBeNull();
    const svg = structuredClone(backup);
    svg.places[0].meters[0].readings[0].photo.contentType = "image/svg+xml";
    expect(parseBackup(JSON.stringify(svg))).toBeNull();
  });
});
