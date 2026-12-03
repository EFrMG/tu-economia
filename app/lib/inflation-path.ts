import type { IndicatorPoint } from "~/lib/indicators";
import { addMonths } from "~/lib/inflation-expectations";

/** Measured months shown before the forecast, ending at the latest one INDEC published. */
export const OBSERVED_MONTHS_SHOWN = 12;

export interface ExpectedMonth {
  /** `YYYY-MM`. */
  month: string;
  /** The REM median for this month's inflation, in percent. */
  median: number;
  /** The 25th and 75th percentiles of the answers. */
  p25: number;
  p75: number;
  participants: number;
}

/** One REM survey's month-by-month forecast of headline inflation, as `scripts/build-rem-expectations.py` writes it. */
export interface ExpectedInflationPath {
  /** `YYYY-MM-DD`, the day the survey closed. */
  survey: string;
  /** Consecutive months, oldest first. */
  months: ExpectedMonth[];
}

export interface InflationPathPoint {
  /** `YYYY-MM`. */
  month: string;
  /** The survey's median; `null` outside its months. */
  expected: number | null;
  /** The monthly inflation INDEC measured; `null` until it is published. */
  actual: number | null;
  /** The survey's 25th and 75th percentiles, only for its months INDEC has not published: once measured, the observed value answers the forecast. */
  quartiles: { p25: number; p75: number } | null;
}

const measuredByMonth = (observed: IndicatorPoint[]) =>
  new Map(observed.map((point) => [point.date.slice(0, 7), point.value]));

/**
 * The last `OBSERVED_MONTHS_SHOWN` measured months followed by the survey's path.
 * The survey's first months are often measured by now, so they carry both values; without measurements the range is the survey's alone.
 */
export function buildInflationPathPoints(
  path: ExpectedInflationPath,
  observed: IndicatorPoint[],
): InflationPathPoint[] {
  const expected = new Map(path.months.map((entry) => [entry.month, entry]));

  const measured = measuredByMonth(observed);
  const firstExpected = path.months[0]?.month;
  const lastExpected = path.months.at(-1)?.month;

  if (firstExpected === undefined || lastExpected === undefined) return [];

  const latestMeasured = [...measured.keys()].sort().at(-1);

  const firstMeasured =
    latestMeasured === undefined
      ? firstExpected
      : addMonths(latestMeasured, 1 - OBSERVED_MONTHS_SHOWN);

  const first = firstMeasured < firstExpected ? firstMeasured : firstExpected;

  const last =
    latestMeasured !== undefined && latestMeasured > lastExpected
      ? latestMeasured
      : lastExpected;

  const points: InflationPathPoint[] = [];

  for (let month = first; month <= last; month = addMonths(month, 1)) {
    const forecast = expected.get(month);
    const actual = measured.get(month) ?? null;

    points.push({
      month,
      expected: forecast?.median ?? null,
      actual,
      quartiles:
        forecast && actual === null
          ? { p25: forecast.p25, p75: forecast.p75 }
          : null,
    });
  }

  return points;
}

/** The fewest and most participants across the survey's months; they differ by a few. */
export function participantRange(path: ExpectedInflationPath) {
  const counts = path.months.map((entry) => entry.participants);

  return counts.length
    ? { min: Math.min(...counts), max: Math.max(...counts) }
    : null;
}

const surveyDate = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "30 de octubre de 2026". */
export const formatSurveyDate = (date: string) =>
  surveyDate.format(new Date(`${date}T12:00:00.000Z`));
