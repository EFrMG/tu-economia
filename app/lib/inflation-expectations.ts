import type { IndicatorPoint } from "~/lib/indicators";

/** A REM forecast of year-on-year inflation is about the month twelve months after its survey: the survey of October 2026 forecasts October 2027. */
export const FORECAST_HORIZON_MONTHS = 12;

/** Years shown by the shorter range; the default range is the whole series. */
export const EXPECTATIONS_RECENT_YEARS = 4;

export const EXPECTATIONS_YEARS_PARAM = "remYears";

export const EXPECTATIONS_VIEW_PARAM = "view";

/** `yearly` compares each 12-month forecast with what happened; `monthly` draws the latest survey's month-by-month path. */
export type ExpectationsView = "yearly" | "monthly";

export const expectationsViewFromParam = (
  value: string | null,
): ExpectationsView => (value === "monthly" ? "monthly" : "yearly");

export interface ExpectationPoint {
  /** `YYYY-MM`, the month the forecast is about. */
  month: string;
  /** The REM median for this month's year-on-year inflation, surveyed twelve months earlier; `null` when there was no survey. */
  expected: number | null;
  /** The year-on-year inflation measured for this month; `null` until INDEC publishes it. */
  actual: number | null;
}

export interface InflationExpectations {
  /** Every month from the first forecast's target to the last one's, oldest first. */
  points: ExpectationPoint[];
}

const monthOf = (date: string) => date.slice(0, 7);

/** `YYYY-MM` shifted by `months`. */
export function addMonths(month: string, months: number): string {
  const index =
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + months;

  const year = Math.floor(index / 12);

  return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/**
 * Pairs each forecast with the inflation measured for the month it is about.
 * The range runs from the first forecast's target to the last one's, so the newest forecasts reach past the latest measured month.
 */
export function buildInflationExpectations(
  expected: IndicatorPoint[],
  actual: IndicatorPoint[],
): InflationExpectations {
  const forecasts = new Map(
    expected.map((point) => [
      addMonths(monthOf(point.date), FORECAST_HORIZON_MONTHS),
      point.value,
    ]),
  );

  const measured = new Map(
    actual.map((point) => [monthOf(point.date), point.value]),
  );

  const targets = [...forecasts.keys()].sort();
  const first = targets[0];
  const last = targets.at(-1);

  if (first === undefined || last === undefined) return { points: [] };

  const points: ExpectationPoint[] = [];

  for (let month = first; month <= last; month = addMonths(month, 1)) {
    points.push({
      month,
      expected: forecasts.get(month) ?? null,
      actual: measured.get(month) ?? null,
    });
  }

  return { points };
}

/** `null` is the whole series. */
export const expectationYearsFromParam = (value: string | null) =>
  value === String(EXPECTATIONS_RECENT_YEARS)
    ? EXPECTATIONS_RECENT_YEARS
    : null;

/** The last `years` years of months, or every point when `years` is `null`. */
export const expectationPointsForYears = (
  points: ExpectationPoint[],
  years: number | null,
) => (years === null ? points : points.slice(-years * 12));

export interface ExpectationsSummary {
  /** The newest forecast and the month it is about. */
  forecast: { month: string; value: number } | null;
  /** The latest month with both a forecast and a measurement. */
  comparison: {
    month: string;
    expected: number;
    actual: number;
    /** Measured minus expected, in percentage points. */
    difference: number;
  } | null;
}

/** The last point that passes `test`; the target's ES2022 library has no `findLast`. */
function lastWhere(
  points: ExpectationPoint[],
  test: (point: ExpectationPoint) => boolean,
) {
  for (let index = points.length - 1; index >= 0; index -= 1)
    if (test(points[index])) return points[index];

  return undefined;
}

export function expectationsSummary(
  points: ExpectationPoint[],
): ExpectationsSummary {
  const forecast = lastWhere(points, (point) => point.expected !== null);

  const compared = lastWhere(
    points,
    (point) => point.expected !== null && point.actual !== null,
  );

  return {
    forecast:
      forecast?.expected != null
        ? { month: forecast.month, value: forecast.expected }
        : null,
    comparison:
      compared?.expected != null && compared.actual != null
        ? {
            month: compared.month,
            expected: compared.expected,
            actual: compared.actual,
            difference:
              Math.round((compared.actual - compared.expected) * 10) / 10,
          }
        : null,
  };
}

const monthDate = (month: string) => new Date(`${month}-15T12:00:00.000Z`);

const longMonth = new Intl.DateTimeFormat("es-AR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const shortMonth = new Intl.DateTimeFormat("es-AR", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

/** "octubre de 2027". */
export const formatExpectationMonth = (month: string) =>
  longMonth.format(monthDate(month));

/** "oct 27", for axis ticks. */
export const formatExpectationTick = (month: string) =>
  shortMonth.format(monthDate(month));

const rate = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const signedRate = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

export const formatExpectationRate = (value: number) =>
  `${rate.format(value)}%`;

export const formatExpectationDifference = (value: number) =>
  `${signedRate.format(value)} pp`;
