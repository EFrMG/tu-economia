import { Acronym } from "~/components/ui/Acronym";
import { ChartSkeleton } from "~/components/ui/ChartSkeleton";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import {
  HistoryChart,
  HistoryLegend,
  type HistoryPoint,
  type HistorySeries,
} from "~/components/ui/HistoryChart";
import { Skeleton } from "~/components/ui/Skeleton";
import type { IndicatorPoint } from "~/lib/indicators";
import {
  formatExpectationMonth,
  formatExpectationRate,
  formatExpectationTick,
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

const SERIES: readonly HistorySeries[] = [
  {
    key: "actual",
    label: "Observada",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
  {
    key: "expected",
    label: "Esperada (mediana del REM)",
    stroke: "var(--color-text-200)",
    textClassName: "text-text-200",
  },
];

/** A forecast month not yet measured lists the middle half of the answers under its median; the chart draws it with a hollow dot. */
const chartPoints = (points: InflationPathPoint[]) =>
  points.map((point): HistoryPoint => ({
    x: point.month,
    values: { actual: point.actual, expected: point.expected },
    remarks: point.quartiles
      ? [
          `Percentiles 25–75: ${formatExpectationRate(point.quartiles.p25)} a ${formatExpectationRate(point.quartiles.p75)}`,
        ]
      : undefined,
  }));

interface InflationPathSectionProps {
  /** `undefined` only while the page hydrates; the path is built ahead of time and is otherwise always present. */
  path?: ExpectedInflationPath;
  /** INDEC's monthly inflation: `undefined` while loading, `null` when it could not be read. */
  observed?: IndicatorPoint[] | null;
}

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

const InflationPathSection = ({
  path,
  observed,
}: InflationPathSectionProps) => {
  const loading = path === undefined || observed === undefined;
  const points = path ? buildInflationPathPoints(path, observed ?? []) : [];

  // Search opens at the heading; the bordered section around it carries the highlight.
  const borderClassName = useAnchorHighlight("trayectoria-inflacion");

  return (
    <section
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="trayectoria-inflacion"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          <Acronym term="REM" /> · BCRA
        </p>
        <h2
          id="trayectoria-inflacion"
          className="font-heading text-headline-md text-text-100"
        >
          Inflación mensual esperada
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          La inflación que los analistas esperan para cada uno de los próximos
          meses, según la mediana del último relevamiento, junto a la que midió
          el INDEC. Cada mes pendiente indica además el rango entre los
          percentiles 25 y 75 de las respuestas.
        </p>
      </div>

      <div>
        {loading ? (
          <>
            <HistoryLegend series={SERIES} />
            <ChartSkeleton lines={2} />
          </>
        ) : (
          <HistoryChart
            points={chartPoints(points)}
            series={SERIES}
            formatValue={formatExpectationRate}
            formatX={formatExpectationMonth}
            formatTick={formatExpectationTick}
            caption="Inflación mensual observada y esperada por el REM, por mes"
            xHeader="Mes"
            fromZero
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        {path ? (
          <span>{surveyLine(path)}</span>
        ) : (
          <Skeleton className="h-3 w-72" />
        )}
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

export { InflationPathSection };
