import { useSearchParams } from "react-router";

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
import { indecServiceUrl } from "~/lib/indec";
import { formatReleaseDate, nextRelease } from "~/lib/indec-calendar";
import {
  LABOUR_RECENT_YEARS,
  LABOUR_SERVICE,
  LABOUR_VIEW_PARAM,
  LABOUR_VIEWS,
  LABOUR_YEARS_PARAM,
  formatLabourChange,
  formatLabourRate,
  formatQuarter,
  formatQuarterShort,
  labourPointsForYears,
  labourSummary,
  labourViewDefinition,
  labourViewFromParam,
  labourYearsFromParam,
  type LabourDirection,
  type LabourMarketData,
  type LabourPoint,
  type LabourRate,
} from "~/lib/labour-market";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

/** The first rate of a view is its main line; the second follows the muted line, as in the other charts. */
const STYLES = [
  {
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
  { stroke: "var(--color-text-200)", textClassName: "text-text-200" },
] as const;

const RANGES = [
  { years: null, label: "Serie completa" },
  {
    years: LABOUR_RECENT_YEARS,
    label: `Últimos ${LABOUR_RECENT_YEARS} años`,
  },
] as const;

const PROVISIONAL_REMARK = "Dato provisorio.";

const changeColor = (value: number | null, direction: LabourDirection) =>
  value === null || value === 0 || direction === "neutral"
    ? "text-text-200"
    : value > 0 === (direction === "worse")
      ? "text-red-text-400"
      : "text-secondary-text-400";

const remarksOf = (point: LabourPoint) => [
  ...(point.provisional ? [PROVISIONAL_REMARK] : []),
  ...(point.note ? [point.note] : []),
];

const chartPoints = (points: LabourPoint[], rates: readonly LabourRate[]) =>
  points.map((point): HistoryPoint => ({
    x: point.period,
    values: Object.fromEntries(rates.map((rate) => [rate, point.rates[rate]])),
    remarks: remarksOf(point),
  }));

interface RateTileProps {
  label: string;
  /** `undefined` while loading, `null` when unavailable. */
  value: number | null | undefined;
  /** Percentage points against the same quarter a year earlier. */
  change: number | null | undefined;
  direction: LabourDirection;
  period: string | null;
  provisional: boolean;
}

/** Renders the same three lines in every state, so the chart below never moves. */
const RateTile = ({
  label,
  value,
  change,
  direction,
  period,
  provisional,
}: RateTileProps) => (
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
          {value === null ? "s/d" : formatLabourRate(value)}
        </p>
        <p className="min-h-lh text-center font-mono text-data-label text-text-400">
          {value === null ? (
            <UnavailableFigureLine />
          ) : period ? (
            `${formatQuarter(period)}${provisional ? " · provisorio" : ""}`
          ) : (
            ""
          )}
        </p>
        <p className="min-h-lh text-center font-mono text-data-label text-text-400">
          {change != null ? (
            <>
              <span className={changeColor(change, direction)}>
                {formatLabourChange(change)}
              </span>{" "}
              interanual
            </>
          ) : (
            ""
          )}
        </p>
      </>
    )}
  </div>
);

interface LabourMarketSectionProps {
  /** `undefined` while loading, `null` when the service could not be read. */
  data?: LabourMarketData | null;
}

const LabourMarketSection = ({ data }: LabourMarketSectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = labourViewFromParam(searchParams.get(LABOUR_VIEW_PARAM));
  const years = labourYearsFromParam(searchParams.get(LABOUR_YEARS_PARAM));
  const { rates } = labourViewDefinition(view);

  const loading = data === undefined;
  const points = data?.points ?? [];
  const summary = labourSummary(points);
  const visible = labourPointsForYears(points, years);
  const release = nextRelease("trabajo");

  const series = rates.map(({ rate, label }, index): HistorySeries => ({
    key: rate,
    label,
    ...STYLES[index],
  }));

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);

    if (value === null) next.delete(key);
    else next.set(key, value);

    setSearchParams(next, { preventScrollReset: true });
  };

  // The view also changes the tiles, but it sits with the period so the chart's options share one line.
  const chartControls = (
    <div className="flex flex-wrap justify-end gap-2">
      <Segmented
        label="Tasas"
        options={LABOUR_VIEWS.map(({ id, label }) => ({ value: id, label }))}
        selected={view}
        disabled={!data}
        onSelect={(value) =>
          update(LABOUR_VIEW_PARAM, value === "desocupacion" ? null : value)
        }
      />
      <Segmented
        label="Período del gráfico"
        options={RANGES.map(({ years: value, label }) => ({ value, label }))}
        selected={years}
        disabled={!data}
        onSelect={(value) =>
          update(LABOUR_YEARS_PARAM, value === null ? null : String(value))
        }
      />
    </div>
  );

  // Search opens at the heading; the bordered section around it carries the highlight.
  const borderClassName = useAnchorHighlight("mercado-de-trabajo");

  return (
    <section
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="mercado-de-trabajo"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          EPH · INDEC
        </p>
        <h2
          id="mercado-de-trabajo"
          className="font-heading text-headline-md text-text-100"
        >
          Mercado de trabajo
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          Tasas trimestrales de la Encuesta Permanente de Hogares en los 31
          aglomerados urbanos. La actividad y el empleo se miden sobre la
          población total; la desocupación y la subocupación, sobre la población
          económicamente activa.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {rates.map(({ rate, label, direction }) => (
          <RateTile
            key={rate}
            label={label}
            value={loading ? undefined : (summary?.latest.rates[rate] ?? null)}
            change={loading ? undefined : (summary?.change[rate] ?? null)}
            direction={direction}
            period={summary?.latest.period ?? null}
            provisional={summary?.latest.provisional ?? false}
          />
        ))}
      </div>

      <div>
        {loading ? (
          <>
            <HistoryLegend series={series} controls={chartControls} />
            <ChartSkeleton lines={2} />
          </>
        ) : visible.length > 0 ? (
          <HistoryChart
            points={chartPoints(
              visible,
              rates.map(({ rate }) => rate),
            )}
            series={series}
            formatValue={formatLabourRate}
            formatAxis={(value) => `${value}%`}
            formatX={formatQuarter}
            formatTick={formatQuarterShort}
            caption={`${rates.map(({ label }) => label).join(" y ")}, por trimestre`}
            xHeader="Trimestre"
            // Unemployment's size matters as much as its movement; employment and activity sit near 45 % and only move a few points, which a zero baseline would flatten.
            fromZero={view === "desocupacion"}
            controls={chartControls}
          />
        ) : (
          <>
            {/* The legend's line stays, so the notice takes the plot's place and nothing below moves. */}
            <HistoryLegend series={series} controls={chartControls} muted />
            <div className="flex h-64 w-full items-center justify-center px-4">
              <UnavailableNotice>
                No fue posible consultar la serie del mercado de trabajo del
                INDEC en este momento.
              </UnavailableNotice>
            </div>
          </>
        )}
      </div>

      {/* A fixed line in every state: the observations themselves live in the tooltip and the screen-reader table. */}
      <p className="text-body-sm text-text-400">
        Los puntos huecos marcan trimestres con una observación del INDEC; se
        leen al señalarlos.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        <span>
          {release
            ? `Próxima publicación: ${formatReleaseDate(release.releaseDate)}`
            : ""}
        </span>
        <a
          href={indecServiceUrl(LABOUR_SERVICE)}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
        >
          Ver el servicio en el INDEC
          <ExternalLinkIcon />
        </a>
      </div>
    </section>
  );
};

export { LabourMarketSection };
