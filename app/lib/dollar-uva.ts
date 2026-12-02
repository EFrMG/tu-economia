import type { IndicatorPoint } from "~/lib/indicators";

/** Years shown by the shorter range; the default range is the whole series. */
export const DOLLAR_UVA_RECENT_YEARS = 4;

export const DOLLAR_UVA_YEARS_PARAM = "uvaYears";

/** One day with both a wholesale dollar and a UVA value. */
export interface DollarUvaPoint {
  /** `YYYY-MM-DD`, a business day of the wholesale dollar. */
  date: string;
  /** Pesos per dollar, BCRA Comunicación A 3500. */
  dollar: number;
  /** Pesos per UVA on the same day. */
  uva: number;
  /** UVA one dollar buys: `dollar / uva`. */
  ratio: number;
}

export interface DollarInUva {
  /** The last day of each month with both values, and the latest day for the current month; oldest first. */
  points: DollarUvaPoint[];
}

const monthOf = (date: string) => date.slice(0, 7);

/**
 * The last day of each month on which both series have a value, oldest first.
 * The dollar's business days choose the dates, so the UVA days the BCRA already lists ahead of today are never used.
 */
export function monthEndPairs(
  dollar: IndicatorPoint[],
  uva: IndicatorPoint[],
): { date: string; dollar: number; uva: number }[] {
  const uvaByDate = new Map(uva.map((point) => [point.date, point.value]));
  const byMonth = new Map<
    string,
    { date: string; dollar: number; uva: number }
  >();

  for (const point of [...dollar].sort((left, right) =>
    left.date.localeCompare(right.date),
  )) {
    const value = uvaByDate.get(point.date);
    if (value === undefined || value <= 0) continue;

    byMonth.set(monthOf(point.date), {
      date: point.date,
      dollar: point.value,
      uva: value,
    });
  }

  return [...byMonth.values()];
}

/** Pairs the stored samples by date; a date missing either value is left out. */
export function buildDollarInUva(
  dollar: IndicatorPoint[],
  uva: IndicatorPoint[],
): DollarInUva {
  return {
    points: monthEndPairs(dollar, uva).map((pair) => ({
      ...pair,
      ratio: pair.dollar / pair.uva,
    })),
  };
}

/** `null` is the whole series. */
export const dollarUvaYearsFromParam = (value: string | null) =>
  value === String(DOLLAR_UVA_RECENT_YEARS) ? DOLLAR_UVA_RECENT_YEARS : null;

/** The last `years` years of months, or every point when `years` is `null`. */
export const dollarUvaPointsForYears = (
  points: DollarUvaPoint[],
  years: number | null,
) => (years === null ? points : points.slice(-years * 12));

export interface DollarUvaSummary {
  latest: DollarUvaPoint;
  /** The mean of every monthly ratio in the series, the latest included. */
  average: number;
  /** The latest ratio against the average, in percent: negative when a dollar buys fewer UVA than on average. */
  difference: number;
  /** The first point the average covers. */
  since: string;
}

export function dollarUvaSummary(
  points: DollarUvaPoint[],
): DollarUvaSummary | null {
  const first = points[0];
  const latest = points.at(-1);

  if (first === undefined || latest === undefined) return null;

  const average =
    points.reduce((sum, point) => sum + point.ratio, 0) / points.length;

  return {
    latest,
    average,
    difference: Math.round((latest.ratio / average - 1) * 1000) / 10,
    since: first.date,
  };
}

const dayDate = (date: string) => new Date(`${date}T12:00:00.000Z`);

const longDay = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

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

/** "28 de noviembre de 2026". */
export const formatDollarUvaDay = (date: string) =>
  longDay.format(dayDate(date));

/** "marzo de 2016". */
export const formatDollarUvaMonth = (date: string) =>
  longMonth.format(dayDate(date));

/** "nov 26", for axis ticks. */
export const formatDollarUvaTick = (date: string) =>
  shortMonth.format(dayDate(date));

const ratio = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const signedPercent = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

/** "0,72 UVA". */
export const formatDollarUvaRatio = (value: number) =>
  `${ratio.format(value)} UVA`;

/** "0,72", for the value axis. */
export const formatDollarUvaAxis = (value: number) => ratio.format(value);

export const formatDollarUvaPesos = (value: number) => pesos.format(value);

/** "−12,3 %". */
export const formatDollarUvaDifference = (value: number) =>
  `${signedPercent.format(value)} %`;
