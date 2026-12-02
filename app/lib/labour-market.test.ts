import { describe, expect, it } from "vitest";

import {
  formatLabourChange,
  formatQuarter,
  formatQuarterShort,
  labourPointsForYears,
  labourSummary,
  labourViewDefinition,
  labourViewFromParam,
  labourYearsFromParam,
  type LabourPoint,
} from "./labour-market";

const point = (period: string, unemployment: number | null): LabourPoint => ({
  period,
  rates: {
    activity: 48,
    employment: 44,
    unemployment,
    underemployment: 11,
  },
  note: null,
  provisional: false,
});

describe("labour market", () => {
  it("compares the latest quarter with the same quarter a year earlier", () => {
    const summary = labourSummary([
      point("2025-T1", 7.9),
      point("2025-T2", 7.6),
      point("2026-T1", 7.8),
      point("2026-T2", 7.9),
    ]);

    expect(summary?.latest.period).toBe("2026-T2");
    expect(summary?.reference?.period).toBe("2025-T2");
    expect(summary?.change.unemployment).toBe(0.3);
    expect(summary?.change.employment).toBe(0);
  });

  it("leaves the change blank without the year-earlier quarter or a value", () => {
    expect(
      labourSummary([point("2026-T2", 7.9)])?.change.unemployment,
    ).toBeNull();
    expect(
      labourSummary([point("2025-T2", null), point("2026-T2", 7.9)])?.change
        .unemployment,
    ).toBeNull();
    expect(labourSummary([])).toBeNull();
  });

  it("reads the view and range parameters, defaulting to unemployment and the whole series", () => {
    expect(labourViewFromParam("empleo")).toBe("empleo");
    expect(labourViewFromParam("otra")).toBe("desocupacion");
    expect(labourViewFromParam(null)).toBe("desocupacion");
    expect(
      labourViewDefinition("empleo").rates.map(({ rate }) => rate),
    ).toEqual(["employment", "activity"]);
    expect(labourYearsFromParam("4")).toBe(4);
    expect(labourYearsFromParam("2")).toBeNull();

    const points = Array.from({ length: 41 }, (_, index) =>
      point(String(index), 1),
    );

    expect(labourPointsForYears(points, 4)).toHaveLength(16);
    expect(labourPointsForYears(points, null)).toHaveLength(41);
  });

  it("formats quarters and changes in Spanish", () => {
    expect(formatQuarter("2026-T2")).toBe("2.º trimestre 2026");
    expect(formatQuarterShort("2026-T2")).toBe("2T 2026");
    expect(formatLabourChange(0.3)).toBe("+0,3 pp");
  });
});
