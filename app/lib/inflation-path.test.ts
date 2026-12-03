import { describe, expect, it } from "vitest";

import {
  buildInflationPathPoints,
  formatSurveyDate,
  participantRange,
  type ExpectedInflationPath,
} from "./inflation-path";

const month = (value: string, median: number, participants = 45) => ({
  month: value,
  median,
  p25: median - 0.1,
  p75: median + 0.1,
  participants,
});

const path: ExpectedInflationPath = {
  survey: "2026-10-30",
  months: [
    month("2026-10", 1.8),
    month("2026-11", 1.7),
    month("2026-12", 1.84, 44),
  ],
};

/** Monthly inflation from 2025-06 to 2026-10, dated at month end as the BCRA serves it. */
const observed = Array.from({ length: 17 }, (_, index) => {
  const date = new Date(Date.UTC(2025, 5 + index + 1, 0));

  return { date: date.toISOString().slice(0, 10), value: 2 + index / 10 };
});

describe("buildInflationPathPoints", () => {
  it("shows the last twelve measured months and then the survey's path", () => {
    const points = buildInflationPathPoints(path, observed);

    expect(points.map((point) => point.month)).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);

    expect(points[0]).toEqual({
      month: "2025-11",
      expected: null,
      actual: 2.5,
      quartiles: null,
    });

    expect(points.at(-3)).toEqual({
      month: "2026-10",
      expected: 1.8,
      actual: 3.6,
      quartiles: null,
    });

    expect(points.at(-1)).toEqual({
      month: "2026-12",
      expected: 1.84,
      actual: null,
      quartiles: { p25: 1.84 - 0.1, p75: 1.84 + 0.1 },
    });
  });

  it("starts at the survey when nothing was measured", () => {
    expect(buildInflationPathPoints(path, []).map((p) => p.month)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("reaches measurements newer than an old survey's last month", () => {
    const old = { survey: "2026-04-30", months: [month("2026-04", 2.1)] };

    const points = buildInflationPathPoints(old, observed);

    expect(points[0].month).toBe("2025-11");
    expect(points.at(-1)).toEqual({
      month: "2026-10",
      expected: null,
      actual: 3.6,
      quartiles: null,
    });

    expect(points.find((point) => point.month === "2026-04")?.expected).toBe(
      2.1,
    );
  });

  it("is empty for a path without months", () => {
    expect(
      buildInflationPathPoints({ survey: "2026-10-30", months: [] }, observed),
    ).toEqual([]);
  });
});

describe("participantRange", () => {
  it("reports the fewest and most participants", () => {
    expect(participantRange(path)).toEqual({ min: 44, max: 45 });
  });
});

describe("formatting", () => {
  it("writes the survey day in Spanish", () => {
    expect(formatSurveyDate("2026-10-30")).toBe("30 de octubre de 2026");
  });
});
