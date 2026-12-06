import type { ReactNode } from "react";
import { useSearchParams } from "react-router";

import { Acronym } from "~/components/ui/Acronym";
import { Button } from "~/components/ui/Button";
import { ChartSkeleton } from "~/components/ui/ChartSkeleton";
import { Collapse } from "~/components/ui/Collapse";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import {
  HistoryChart,
  HistoryLegend,
  bandLegend,
  type HistoryBand,
  type HistoryPoint,
  type HistorySeries,
} from "~/components/ui/HistoryChart";
import { ReservedWidth } from "~/components/ui/ReservedWidth";
import { Segmented } from "~/components/ui/Segmented";
import { Skeleton } from "~/components/ui/Skeleton";
import {
  UnavailableFigureLine,
  UnavailableNotice,
} from "~/components/ui/UnavailableNotice";
import type { IndicatorPoint } from "~/lib/indicators";
import {
  EXPECTATIONS_RECENT_YEARS,
  EXPECTATIONS_VIEW_PARAM,
  EXPECTATIONS_YEARS_PARAM,
  FORECAST_HORIZON_MONTHS,
  addMonths,
  expectationPointsForYears,
  expectationYearsFromParam,
  expectationsSummary,
  expectationsViewFromParam,
  formatExpectationDifference,
  formatExpectationMonth,
  formatExpectationRate,
  formatExpectationTick,
  type ExpectationPoint,
  type InflationExpectations,
} from "~/lib/inflation-expectations";
import {
  buildInflationPathPoints,
  formatSurveyDate,
  participantRange,
  type ExpectedInflationPath,
  type InflationPathPoint,
} from "~/lib/inflation-path";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

const REM_URL =
  "https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/";

const seriesFor = (expectedLabel: string): readonly HistorySeries[] => [
  {
    key: "actual",
    label: "Observada",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
  {
    key: "expected",
    label: expectedLabel,
    stroke: "var(--color-text-200)",
    textClassName: "text-text-200",
  },
];

const SERIES: Record<"yearly" | "monthly", readonly HistorySeries[]> = {
  yearly: seriesFor("Esperada 12 meses antes"),
  monthly: seriesFor("Esperada (mediana del REM)"),
};

/** The middle half of the answers for each month not yet measured, in the forecast's colour. */
const QUARTILE_BAND: HistoryBand = {
  label: "Percentiles 25–75",
  fill: "var(--color-text-200)",
  textClassName: "text-text-300",
};

const RANGES = [
  { years: null, label: "Serie completa" },
  {
    years: EXPECTATIONS_RECENT_YEARS,
    label: `Últimos ${EXPECTATIONS_RECENT_YEARS} años`,
  },
] as const;

/** Inflation above the forecast reads as a negative surprise; below it, as a positive one. */
const differenceColor = (value: number) =>
  value === 0
    ? "text-text-200"
    : value > 0
      ? "text-red-text-400"
      : "text-secondary-text-400";

const surveyMonth = (month: string) =>
  formatExpectationMonth(addMonths(month, -FORECAST_HORIZON_MONTHS));

const yearlyChartPoints = (points: ExpectationPoint[]) =>
  points.map((point): HistoryPoint => ({
    x: point.month,
    values: { actual: point.actual, expected: point.expected },
  }));

/** A forecast month not yet measured spans the middle half of the answers as a band, lists it under its median and is drawn with a hollow dot. */
const monthlyChartPoints = (points: InflationPathPoint[]) =>
  points.map((point): HistoryPoint => ({
    x: point.month,
    values: { actual: point.actual, expected: point.expected },
    range: point.quartiles ? [point.quartiles.p25, point.quartiles.p75] : null,
    remarks: point.quartiles
      ? [
          `Percentiles 25–75: ${formatExpectationRate(point.quartiles.p25)} a ${formatExpectationRate(point.quartiles.p75)}`,
        ]
      : undefined,
  }));

const surveyLine = (path: ExpectedInflationPath) => {
  const range = participantRange(path);

  const participants =
    range === null
      ? ""
      : range.min === range.max
        ? ` · ${range.max} participantes`
        : ` · entre ${range.min} y ${range.max} participantes`;

  return `Relevamiento del ${formatSurveyDate(path.survey)}${participants}`;
};

interface TileProps {
  label: string;
  /** `undefined` while loading, `null` when unavailable. */
  value: number | null | undefined;
  detail: ReactNode;
  note: ReactNode;
}

/** Renders the same three lines in every state, so the chart below never moves. */
const Tile = ({ label, value, detail, note }: TileProps) => (
  <div className="stack-2 border border-base-700 bg-base-900/75 p-4">
    <p className="font-mono text-label-caps text-text-200 uppercase">{label}</p>
    {value === undefined ? (
      <>
        <Skeleton className="mx-auto h-lh w-28 text-data-display" />
        <Skeleton className="mx-auto h-lh w-48 text-data-label" />
        <Skeleton className="mx-auto h-lh w-40 text-data-label" />
      </>
    ) : (
      <>
        <p className="text-center font-mono text-data-display text-text-100">
          {value === null ? "s/d" : formatExpectationRate(value)}
        </p>
        <p className="min-h-lh text-center font-mono text-data-label text-text-400">
          {value === null ? <UnavailableFigureLine /> : detail}
        </p>
        <p className="min-h-lh text-center font-mono text-data-label text-text-400">
          {note}
        </p>
      </>
    )}
  </div>
);

interface InflationExpectationsSectionProps {
  /** `undefined` while loading, `null` when the series could not be read. */
  data?: InflationExpectations | null;
  /** The latest survey's month-by-month path, built ahead of time; `undefined` only while the page hydrates. */
  path?: ExpectedInflationPath;
  /** INDEC's monthly inflation: `undefined` while loading, `null` when it could not be read. */
  observed?: IndicatorPoint[] | null;
}

const InflationExpectationsSection = ({
  data,
  path,
  observed,
}: InflationExpectationsSectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const years = expectationYearsFromParam(
    searchParams.get(EXPECTATIONS_YEARS_PARAM),
  );

  const view = expectationsViewFromParam(
    searchParams.get(EXPECTATIONS_VIEW_PARAM),
  );

  const monthly = view === "monthly";

  const loading = monthly
    ? path === undefined || observed === undefined
    : data === undefined;

  const points = data?.points ?? [];
  const { forecast, comparison } = expectationsSummary(points);
  const visible = expectationPointsForYears(points, years);

  const monthlyPoints = path
    ? buildInflationPathPoints(path, observed ?? [])
    : [];

  const selectYears = (value: number | null) => {
    const next = new URLSearchParams(searchParams);

    if (value === null) next.delete(EXPECTATIONS_YEARS_PARAM);
    else next.set(EXPECTATIONS_YEARS_PARAM, String(value));

    setSearchParams(next, { preventScrollReset: true });
  };

  // The button names the view it switches to, as the dollar's historical chart does; the chart's period stays in its legend.
  const otherView = new URLSearchParams(searchParams);

  if (monthly) otherView.delete(EXPECTATIONS_VIEW_PARAM);
  else otherView.set(EXPECTATIONS_VIEW_PARAM, "monthly");

  const periods = (
    <Segmented
      label="Período del gráfico"
      options={RANGES.map(({ years: value, label }) => ({
        value,
        label,
      }))}
      selected={years}
      disabled={!data}
      onSelect={selectYears}
    />
  );

  // The monthly path has no period; the switch stays as an invisible strut of no width, so the legend's line keeps its height across views and its labels keep the room.
  const controls = monthly ? (
    <div className="invisible w-0 overflow-hidden" inert>
      {periods}
    </div>
  ) : (
    periods
  );

  const series = SERIES[view];
  const legend = monthly ? [...series, bandLegend(QUARTILE_BAND)] : series;

  // Search opens at the heading; the bordered section around it carries the highlight.
  const borderClassName = useAnchorHighlight("expectativas-inflacion");

  return (
    <section
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="expectativas-inflacion"
      aria-busy={loading || undefined}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="stack-2">
          <p className="font-mono text-label-caps text-text-200 uppercase">
            <Acronym term="REM" /> · BCRA
          </p>
          <h2
            id="expectativas-inflacion"
            className="font-heading text-headline-md text-text-100"
          >
            Inflación esperada
          </h2>
          {/* The two descriptions are kept the same length, so they wrap alike and switching views never moves what follows. */}
          <p className="max-w-2xl text-body-sm text-text-300">
            {monthly
              ? "La inflación mensual que los analistas esperan para cada uno de los próximos meses, frente a la que midió el INDEC."
              : "La inflación interanual que los analistas esperaban para cada mes, doce meses antes, frente a la que midió el INDEC."}
          </p>
        </div>

        {/* Both labels keep one width, so the title beside them wraps alike in either view. */}
        <ReservedWidth
          alternatives={[
            <Button key="other" variant="outline" size="sm" tabIndex={-1}>
              {monthly ? "Mensual" : "Interanual"}
            </Button>,
          ]}
        >
          <Button
            href={`?${otherView}`}
            preventScrollReset
            variant="outline"
            size="sm"
          >
            {monthly ? "Interanual" : "Mensual"}
          </Button>
        </ReservedWidth>
      </div>

      <div>
        {/* The yearly figures grow in and out, so the chart and the page below glide instead of jumping; the gap to the chart travels with them. */}
        <Collapse open={!monthly}>
          <div className="grid gap-4 pb-6 sm:grid-cols-2">
            <Tile
              label="Esperada a 12 meses"
              value={loading ? undefined : (forecast?.value ?? null)}
              detail={
                forecast
                  ? `Interanual a ${formatExpectationMonth(forecast.month)}`
                  : ""
              }
              note={
                forecast ? `Relevamiento de ${surveyMonth(forecast.month)}` : ""
              }
            />
            <Tile
              label="Observada frente a la esperada"
              value={loading ? undefined : (comparison?.actual ?? null)}
              detail={
                comparison
                  ? `${formatExpectationMonth(comparison.month)} · esperada ${formatExpectationRate(comparison.expected)}`
                  : ""
              }
              note={
                comparison ? (
                  <>
                    <span className={differenceColor(comparison.difference)}>
                      {formatExpectationDifference(comparison.difference)}
                    </span>{" "}
                    frente a lo esperado
                  </>
                ) : (
                  ""
                )
              }
            />
          </div>
        </Collapse>

        {loading ? (
          <>
            <HistoryLegend series={legend} controls={controls} />
            <ChartSkeleton lines={2} />
          </>
        ) : monthly ? (
          <HistoryChart
            points={monthlyChartPoints(monthlyPoints)}
            series={series}
            formatValue={formatExpectationRate}
            formatX={formatExpectationMonth}
            formatTick={formatExpectationTick}
            caption="Inflación mensual observada y esperada por el REM, por mes"
            xHeader="Mes"
            fromZero
            controls={controls}
            band={QUARTILE_BAND}
          />
        ) : visible.length > 0 ? (
          <HistoryChart
            points={yearlyChartPoints(visible)}
            series={series}
            formatValue={formatExpectationRate}
            formatAxis={(value) => `${value}%`}
            formatX={formatExpectationMonth}
            formatTick={formatExpectationTick}
            caption="Inflación interanual esperada 12 meses antes y observada, por mes"
            xHeader="Mes"
            fromZero
            controls={controls}
          />
        ) : (
          <>
            {/* The legend's line stays, so the notice takes the plot's place and nothing below moves. */}
            <HistoryLegend series={legend} controls={controls} muted />
            <div className="flex h-64 w-full items-center justify-center px-4">
              <UnavailableNotice>
                No fue posible consultar las expectativas de inflación del BCRA
                en este momento.
              </UnavailableNotice>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        {monthly ? (
          path ? (
            <span>{surveyLine(path)}</span>
          ) : (
            <Skeleton className="h-3 w-72" />
          )
        ) : null}
        <a
          href={REM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
        >
          Ver el relevamiento en el BCRA
          <ExternalLinkIcon />
        </a>
      </div>
    </section>
  );
};

export { InflationExpectationsSection };
