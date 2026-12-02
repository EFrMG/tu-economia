/** INDEC's labour-market rates from the Encuesta Permanente de Hogares, per quarter. */
export const LABOUR_SERVICE = "mercado_trabajo_eph";

export type LabourRate =
  "activity" | "employment" | "unemployment" | "underemployment";

export type LabourRates = Record<LabourRate, number | null>;

export interface LabourPoint {
  /** `YYYY-T1` to `YYYY-T4`. */
  period: string;
  rates: LabourRates;
  /** INDEC's observation for the quarter, such as an agglomeration left out; the provisional mark is `provisional` instead. */
  note: string | null;
  provisional: boolean;
}

export interface LabourMarketData {
  /** Oldest quarter first. */
  points: LabourPoint[];
}

/** How a rise reads: `worse` is red, `better` green, `neutral` keeps the text colour. */
export type LabourDirection = "worse" | "better" | "neutral";

interface LabourRateDefinition {
  rate: LabourRate;
  label: string;
  direction: LabourDirection;
}

/** Two views of two rates each; the first rate of a view is its main line. */
export const LABOUR_VIEWS = [
  {
    id: "desocupacion",
    label: "Desocupación",
    rates: [
      { rate: "unemployment", label: "Desocupación", direction: "worse" },
      { rate: "underemployment", label: "Subocupación", direction: "worse" },
    ],
  },
  {
    id: "empleo",
    label: "Empleo",
    rates: [
      { rate: "employment", label: "Empleo", direction: "better" },
      { rate: "activity", label: "Actividad", direction: "neutral" },
    ],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  rates: readonly [LabourRateDefinition, LabourRateDefinition];
}[];

export type LabourView = (typeof LABOUR_VIEWS)[number]["id"];

/** Years shown by the shorter range; the default range is the whole series. */
export const LABOUR_RECENT_YEARS = 4;

export const LABOUR_VIEW_PARAM = "labourView";
export const LABOUR_YEARS_PARAM = "labourYears";

export const labourViewFromParam = (value: string | null): LabourView =>
  value === "empleo" ? "empleo" : "desocupacion";

export const labourViewDefinition = (view: LabourView) =>
  LABOUR_VIEWS.find((definition) => definition.id === view) ?? LABOUR_VIEWS[0];

/** `null` is the whole series. */
export const labourYearsFromParam = (value: string | null) =>
  value === String(LABOUR_RECENT_YEARS) ? LABOUR_RECENT_YEARS : null;

/** The last `years` years of quarters, or every point when `years` is `null`. */
export const labourPointsForYears = (
  points: LabourPoint[],
  years: number | null,
) => (years === null ? points : points.slice(-years * 4));

const quarterOf = (period: string) => ({
  year: Number(period.slice(0, 4)),
  quarter: Number(period.slice(6, 7)),
});

/** The same quarter one year earlier, when the series has it. */
export const yearEarlierQuarter = (points: LabourPoint[], point: LabourPoint) =>
  points.find(
    (candidate) =>
      candidate.period ===
      `${quarterOf(point.period).year - 1}-${point.period.slice(5)}`,
  ) ?? null;

export interface LabourSummary {
  latest: LabourPoint;
  /** The same quarter a year earlier; `null` when the series does not reach back that far. */
  reference: LabourPoint | null;
  /** Percentage-point changes against `reference`. */
  change: LabourRates;
}

const difference = (current: number | null, previous: number | null) =>
  current === null || previous === null
    ? null
    : Math.round((current - previous) * 10) / 10;

export function labourSummary(points: LabourPoint[]): LabourSummary | null {
  const latest = points.at(-1);
  if (!latest) return null;

  const reference = yearEarlierQuarter(points, latest);
  const change = (rate: LabourRate) =>
    difference(latest.rates[rate], reference?.rates[rate] ?? null);

  return {
    latest,
    reference,
    change: {
      activity: change("activity"),
      employment: change("employment"),
      unemployment: change("unemployment"),
      underemployment: change("underemployment"),
    },
  };
}

/** "2.º trimestre 2026". */
export const formatQuarter = (period: string) => {
  const { year, quarter } = quarterOf(period);

  return `${quarter}.º trimestre ${year}`;
};

/** "2T 2026", for axis ticks. */
export const formatQuarterShort = (period: string) => {
  const { year, quarter } = quarterOf(period);

  return `${quarter}T ${year}`;
};

const rate = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const points = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

export const formatLabourRate = (value: number) => `${rate.format(value)}%`;

export const formatLabourChange = (value: number) =>
  `${points.format(value)} pp`;
