import { describe, expect, it } from "vitest";

import {
  formatLabourChange,
  formatLabourShare,
  formatLabourShareChange,
  informalShare,
  informalShareChange,
  labourNoteForView,
  labourPointsForView,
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
    formal: null,
    informal: null,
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
    expect(labourViewFromParam("formalidad")).toBe("formalidad");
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

  it("computes the informal share of the employed from the two population rates", () => {
    const rates = {
      ...point("2026-T2", 7.9).rates,
      formal: 24.7,
      informal: 20.2,
    };

    expect(informalShare(rates)).toBeCloseTo((20.2 / 44.9) * 100);
    expect(formatLabourShare(informalShare(rates)!)).toBe("45%");
    expect(informalShare(point("2023-T3", 5.7).rates)).toBeNull();
    expect(informalShare({ ...rates, formal: 0, informal: 0 })).toBeNull();
  });

  it("changes the informal share by the difference of the shares as shown", () => {
    const quarter = (period: string, formal: number, informal: number) => ({
      ...point(period, 7),
      rates: { ...point(period, 7).rates, formal, informal },
    });

    // 19.2 / 44.4 = 43.2 % a year earlier, 20.2 / 44.9 = 45.0 % now: shown as 43 % and 45 %.
    const summary = labourSummary([
      quarter("2025-T2", 25.2, 19.2),
      quarter("2026-T2", 24.7, 20.2),
    ])!;

    expect(informalShareChange(summary)).toBe(2);
    expect(formatLabourShareChange(2)).toBe("+2 pp");
    expect(formatLabourShareChange(0)).toBe("0 pp");
    expect(
      informalShareChange(labourSummary([quarter("2026-T2", 24.7, 20.2)])!),
    ).toBeNull();
  });

  it("leaves the quarters before the formality data out of that view only, and its note out of the others", () => {
    const early = point("2023-T3", 5.7);

    const start = {
      ...point("2023-T4", 5.7),
      rates: { ...point("2023-T4", 5.7).rates, formal: 26.7, informal: 18.9 },
      note: "La información respecto a la condición de formalidad en el emplo se encuentra disponible a partir del cuarto trimestre de 2023.",
    };

    expect(labourPointsForView([early, start], "formalidad")).toEqual([start]);
    expect(labourPointsForView([early, start], "desocupacion")).toHaveLength(2);
    expect(labourNoteForView(start, "formalidad")).toBe(start.note);
    expect(labourNoteForView(start, "empleo")).toBeNull();
    expect(
      labourNoteForView({ ...early, note: "Sin Gran Resistencia." }, "empleo"),
    ).toBe("Sin Gran Resistencia.");
  });

  it("formats quarters and changes in Spanish", () => {
    expect(formatQuarter("2026-T2")).toBe("2.º trimestre 2026");
    expect(formatQuarterShort("2026-T2")).toBe("2T 2026");
    expect(formatLabourChange(0.3)).toBe("+0,3 pp");
  });
});
