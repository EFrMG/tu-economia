/** INDEC's labour-market rates from the Encuesta Permanente de Hogares, per quarter. */
export const LABOUR_SERVICE = "mercado_trabajo_eph";

export type LabourRate =
  | "activity"
  | "employment"
  | "unemployment"
  | "underemployment"
  | "formal"
  | "informal";

export type LabourRates = Record<LabourRate, number | null>;

export interface LabourPoint {
  /** `YYYY-T1` to `YYYY-T4`. */
  period: string;
  rates: LabourRates;
  /** INDEC's observation for the quarter, such as an agglomeration left out or the start of the formality data; the provisional mark is `provisional` instead. */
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

/**
 * Three views of two rates each; the first rate of a view is its main line.
 * `fromZero` starts the value axis at zero where the rates' size matters as much as their movement; employment and activity sit near 45 % and move a few points, which a zero baseline would flatten.
 */
export const LABOUR_VIEWS = [
  {
    id: "desocupacion",
    label: "Desocupación",
    rates: [
      { rate: "unemployment", label: "Desocupación", direction: "worse" },
      { rate: "underemployment", label: "Subocupación", direction: "worse" },
    ],
    fromZero: true,
  },
  {
    id: "empleo",
    label: "Empleo",
    rates: [
      { rate: "employment", label: "Empleo", direction: "better" },
      { rate: "activity", label: "Actividad", direction: "neutral" },
    ],
    fromZero: false,
  },
  {
    id: "formalidad",
    label: "Formalidad",
    rates: [
      { rate: "formal", label: "Empleo formal", direction: "better" },
      // Over the whole population, informal employment also rises when more people find any work, so its change is not coloured; the informal share of the employed carries that reading.
      { rate: "informal", label: "Empleo informal", direction: "neutral" },
    ],
    fromZero: true,
  },
] as const satisfies readonly {
  id: string;
  label: string;
  rates: readonly [LabourRateDefinition, LabourRateDefinition];
  fromZero: boolean;
}[];

export type LabourView = (typeof LABOUR_VIEWS)[number]["id"];

/** Years shown by the shorter range; the default range is the whole series. */
export const LABOUR_RECENT_YEARS = 4;

export const LABOUR_VIEW_PARAM = "labourView";
export const LABOUR_YEARS_PARAM = "labourYears";

export const labourViewFromParam = (value: string | null): LabourView =>
  value === "empleo" || value === "formalidad" ? value : "desocupacion";

export const labourViewDefinition = (view: LabourView) =>
  LABOUR_VIEWS.find((definition) => definition.id === view) ?? LABOUR_VIEWS[0];

/** `null` is the whole series. */
export const labourYearsFromParam = (value: string | null) =>
  value === String(LABOUR_RECENT_YEARS) ? LABOUR_RECENT_YEARS : null;

/** The quarters with a value for any of the view's rates: the formality rates start in the fourth quarter of 2023, so that view leaves the earlier quarters out instead of drawing an empty stretch. */
export const labourPointsForView = (
  points: LabourPoint[],
  view: LabourView,
) => {
  const { rates } = labourViewDefinition(view);

  return points.filter((point) =>
    rates.some(({ rate }) => point.rates[rate] !== null),
  );
};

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
      formal: change("formal"),
      informal: change("informal"),
    },
  };
}

/**
 * The share of the employed in informal jobs, in percent, computed here from INDEC's two rates, which are both over the whole population: informal / (formal + informal).
 * Both rates are rounded to one decimal, so the share is shown in whole percent.
 */
export function informalShare(rates: LabourRates): number | null {
  const { formal, informal } = rates;

  if (formal === null || informal === null || formal + informal <= 0)
    return null;

  return (informal / (formal + informal)) * 100;
}

/**
 * The informal share's change against the same quarter a year earlier, in whole percentage points.
 * It subtracts the two shares as shown (rounded to whole percent), so the change always agrees with the figures a reader can compare.
 */
export function informalShareChange(summary: LabourSummary): number | null {
  const latest = informalShare(summary.latest.rates);
  const reference = summary.reference && informalShare(summary.reference.rates);

  return latest === null || reference === null
    ? null
    : Math.round(latest) - Math.round(reference);
}

/** INDEC's note on the quarter the formality rates start; it only concerns the formality view. */
const FORMALITY_NOTE = /formalidad/i;

/** The point's INDEC note when it concerns the rates `view` shows. */
export const labourNoteForView = (point: LabourPoint, view: LabourView) =>
  point.note !== null &&
  view !== "formalidad" &&
  FORMALITY_NOTE.test(point.note)
    ? null
    : point.note;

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

const wholePercent = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
});

/** "45%". */
export const formatLabourShare = (value: number) =>
  `${wholePercent.format(value)}%`;

export const formatLabourChange = (value: number) =>
  `${points.format(value)} pp`;

const wholePoints = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});

/** "+2 pp", for the informal share's change. */
export const formatLabourShareChange = (value: number) =>
  `${wholePoints.format(value)} pp`;
