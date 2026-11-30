import type { ReactNode } from "react";
import { useSearchParams } from "react-router";

import { Acronym } from "~/components/ui/Acronym";
import { ChartSkeleton } from "~/components/ui/ChartSkeleton";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import {
  HistoryChart,
  HistoryLegend,
  type HistoryPoint,
  type HistorySeries,
} from "~/components/ui/HistoryChart";
import { Segmented } from "~/components/ui/Segmented";
import { Skeleton } from "~/components/ui/Skeleton";
import {
  UnavailableFigureLine,
  UnavailableNotice,
} from "~/components/ui/UnavailableNotice";
import {
  EXPECTATIONS_RECENT_YEARS,
  EXPECTATIONS_YEARS_PARAM,
  FORECAST_HORIZON_MONTHS,
  addMonths,
  expectationPointsForYears,
  expectationYearsFromParam,
  expectationsSummary,
  formatExpectationDifference,
  formatExpectationMonth,
  formatExpectationRate,
  formatExpectationTick,
  type ExpectationPoint,
  type InflationExpectations,
} from "~/lib/inflation-expectations";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

const REM_URL =
  "https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/";

const SERIES: readonly HistorySeries[] = [
  {
    key: "actual",
    label: "Observada",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
  {
    key: "expected",
    label: "Esperada 12 meses antes",
    stroke: "var(--color-text-200)",
    textClassName: "text-text-200",
  },
];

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

const chartPoints = (points: ExpectationPoint[]) =>
  points.map((point): HistoryPoint => ({
    x: point.month,
    values: { actual: point.actual, expected: point.expected },
  }));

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
}

const InflationExpectationsSection = ({
  data,
}: InflationExpectationsSectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const years = expectationYearsFromParam(
    searchParams.get(EXPECTATIONS_YEARS_PARAM),
  );

  const loading = data === undefined;
  const points = data?.points ?? [];
  const { forecast, comparison } = expectationsSummary(points);
  const visible = expectationPointsForYears(points, years);

  const selectYears = (value: number | null) => {
    const next = new URLSearchParams(searchParams);

    if (value === null) next.delete(EXPECTATIONS_YEARS_PARAM);
    else next.set(EXPECTATIONS_YEARS_PARAM, String(value));

    setSearchParams(next, { preventScrollReset: true });
  };

  const rangeToggle = (
    <Segmented
      label="Período del gráfico"
      options={RANGES.map(({ years: value, label }) => ({ value, label }))}
      selected={years}
      disabled={!data}
      onSelect={selectYears}
    />
  );

  // Search opens at the heading; the bordered section around it carries the highlight.
  const borderClassName = useAnchorHighlight("expectativas-inflacion");

  return (
    <section
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="expectativas-inflacion"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          <Acronym term="REM" /> · BCRA
        </p>
        <h2
          id="expectativas-inflacion"
          className="font-heading text-headline-md text-text-100"
        >
          Inflación esperada y observada
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          La inflación interanual que los analistas esperaban para cada mes,
          frente a la que midió el INDEC.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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

      <div>
        {loading ? (
          <>
            <HistoryLegend series={SERIES} controls={rangeToggle} />
            <ChartSkeleton lines={2} />
          </>
        ) : visible.length > 0 ? (
          <HistoryChart
            points={chartPoints(visible)}
            series={SERIES}
            formatValue={formatExpectationRate}
            formatAxis={(value) => `${value}%`}
            formatX={formatExpectationMonth}
            formatTick={formatExpectationTick}
            caption="Inflación interanual esperada 12 meses antes y observada, por mes"
            xHeader="Mes"
            fromZero
            controls={rangeToggle}
          />
        ) : (
          <>
            {/* The legend's line stays, so the notice takes the plot's place and nothing below moves. */}
            <HistoryLegend series={SERIES} controls={rangeToggle} muted />
            <div className="flex h-64 w-full items-center justify-center px-4">
              <UnavailableNotice>
                No fue posible consultar las expectativas de inflación del BCRA
                en este momento.
              </UnavailableNotice>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        <a
          href={REM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
        >
          Ver el relevamiento en el BCRA
          <ExternalLinkIcon />
        </a>
      </div>
    </section>
  );
};

export { InflationExpectationsSection };
