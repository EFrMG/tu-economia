import { describe, expect, it } from "vitest";

import {
  buildDollarInUva,
  dollarUvaPointsForYears,
  dollarUvaSummary,
  dollarUvaYearsFromParam,
  formatDollarUvaDifference,
  formatDollarUvaRatio,
  monthEndPairs,
} from "./dollar-uva";

describe("dollar in UVA", () => {
  it("keeps the last day of each month on which both series have a value", () => {
    expect(
      monthEndPairs(
        [
          { date: "2026-11-30", value: 1600 },
          { date: "2026-10-30", value: 1440 },
          { date: "2026-10-31", value: 1450 },
          { date: "2026-12-01", value: 1620 },
        ],
        [
          { date: "2026-10-30", value: 1949 },
          { date: "2026-10-31", value: 1950 },
          { date: "2026-11-30", value: 2200 },
          { date: "2026-12-15", value: 2245 },
        ],
      ),
    ).toEqual([
      { date: "2026-10-31", dollar: 1450, uva: 1950 },
      { date: "2026-11-30", dollar: 1600, uva: 2200 },
    ]);
  });

  it("divides the dollar by the UVA and compares the latest month with the average", () => {
    const { points } = buildDollarInUva(
      [
        { date: "2016-03-31", value: 15 },
        { date: "2016-04-29", value: 12 },
        { date: "2016-05-31", value: 9 },
      ],
      [
        { date: "2016-03-31", value: 15 },
        { date: "2016-04-29", value: 12 },
        { date: "2016-05-31", value: 15 },
      ],
    );

    expect(points.map((point) => point.ratio)).toEqual([1, 1, 0.6]);

    const summary = dollarUvaSummary(points);

    expect(summary?.latest.date).toBe("2016-05-31");
    expect(summary?.average).toBeCloseTo(2.6 / 3);
    expect(summary?.difference).toBe(-30.8);
    expect(summary?.since).toBe("2016-03-31");
  });

  it("has no summary without points", () => {
    expect(dollarUvaSummary([])).toBeNull();
  });

  it("reads the range parameter and keeps the last years of months", () => {
    expect(dollarUvaYearsFromParam("4")).toBe(4);
    expect(dollarUvaYearsFromParam("7")).toBeNull();
    expect(dollarUvaYearsFromParam(null)).toBeNull();

    const points = Array.from({ length: 60 }, (_, index) => ({
      date: String(index),
      dollar: 1,
      uva: 1,
      ratio: 1,
    }));

    expect(dollarUvaPointsForYears(points, 4)).toHaveLength(48);
    expect(dollarUvaPointsForYears(points, null)).toHaveLength(60);
  });

  it("formats the ratio and the signed difference in Spanish", () => {
    expect(formatDollarUvaRatio(0.7234)).toBe("0,72 UVA");
    expect(formatDollarUvaDifference(-12.34)).toBe("-12,3 %");
    expect(formatDollarUvaDifference(5)).toBe("+5,0 %");
  });
});
