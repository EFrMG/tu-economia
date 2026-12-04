import { describe, expect, it } from "vitest";

import {
  addMonths,
  buildInflationExpectations,
  expectationPointsForYears,
  expectationsSummary,
  expectationsViewFromParam,
  expectationYearsFromParam,
} from "./inflation-expectations";

const point = (date: string, value: number) => ({ date, value });

describe("inflation expectations", () => {
  it("shifts months across year boundaries", () => {
    expect(addMonths("2026-10", 12)).toBe("2027-10");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2016-06", 12)).toBe("2017-06");
  });

  it("pairs each forecast with the month twelve months after its survey, as the REM defines it", () => {
    // The REM of June 2016 forecast 21.5 % for June 2017, which INDEC later measured at 21.8 %.
    const { points } = buildInflationExpectations(
      [point("2016-06-30", 21.5), point("2016-07-31", 21)],
      [point("2017-05-31", 24), point("2017-06-30", 21.8)],
    );

    expect(points).toEqual([
      { month: "2017-06", expected: 21.5, actual: 21.8 },
      { month: "2017-07", expected: 21, actual: null },
    ]);
  });

  it("runs from the first target to the last, leaving months without a survey or a measurement empty", () => {
    const { points } = buildInflationExpectations(
      [point("2025-01-31", 30), point("2025-03-31", 28)],
      [point("2026-01-31", 32), point("2026-02-28", 31)],
    );

    expect(points).toEqual([
      { month: "2026-01", expected: 30, actual: 32 },
      { month: "2026-02", expected: null, actual: 31 },
      { month: "2026-03", expected: 28, actual: null },
    ]);
  });

  it("has no points without forecasts", () => {
    expect(
      buildInflationExpectations([], [point("2026-01-31", 32)]).points,
    ).toEqual([]);
  });

  it("summarizes the newest forecast and the latest month that can be compared", () => {
    const summary = expectationsSummary([
      { month: "2026-08", expected: 25.2, actual: 33.4 },
      { month: "2026-09", expected: 24, actual: null },
      { month: "2027-10", expected: 21.8, actual: null },
    ]);

    expect(summary).toEqual({
      forecast: { month: "2027-10", value: 21.8 },
      comparison: {
        month: "2026-08",
        expected: 25.2,
        actual: 33.4,
        difference: 8.2,
      },
    });

    expect(expectationsSummary([])).toEqual({
      forecast: null,
      comparison: null,
    });
  });

  it("opens the monthly path only when asked, and the year-on-year comparison otherwise", () => {
    expect(expectationsViewFromParam("monthly")).toBe("monthly");
    expect(expectationsViewFromParam("yearly")).toBe("yearly");
    expect(expectationsViewFromParam("other")).toBe("yearly");
    expect(expectationsViewFromParam(null)).toBe("yearly");
  });

  it("reads only the documented range and slices whole years", () => {
    expect(expectationYearsFromParam("4")).toBe(4);
    expect(expectationYearsFromParam("3")).toBeNull();
    expect(expectationYearsFromParam(null)).toBeNull();

    const months = Array.from({ length: 60 }, (_, index) => ({
      month: addMonths("2022-11", index),
      expected: 1,
      actual: 1,
    }));

    expect(expectationPointsForYears(months, 4)).toHaveLength(48);
    expect(expectationPointsForYears(months, null)).toHaveLength(60);
  });
});
