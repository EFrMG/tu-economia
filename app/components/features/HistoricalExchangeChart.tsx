import { useEffect, type ReactNode } from "react";
import { useSearchParams } from "react-router";

import {
  CHART_PERIODS,
  chartPeriodFromSearchParam,
  gapPeriodChange,
  historicalGap,
  historyForCalendarDays,
  type HistoricalChartPoint,
  type HistoricalChartView,
} from "~/lib/exchange-rate-history";
import { formatAmount } from "~/lib/format";
import {
  UnavailableNotice,
  UnavailableStatus,
} from "~/components/ui/UnavailableNotice";
import { Button } from "~/components/ui/Button";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import { Skeleton } from "~/components/ui/Skeleton";
import { ChartSkeleton } from "~/components/ui/ChartSkeleton";
import { Collapse } from "~/components/ui/Collapse";
import {
  HistoryChart,
  HistoryLegend,
  type HistorySeries,
} from "~/components/ui/HistoryChart";
import { ReservedWidth } from "~/components/ui/ReservedWidth";
import { Segmented } from "~/components/ui/Segmented";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

interface HistoricalExchangeChartProps {
  points: HistoricalChartPoint[];
  asOf: string;
  failedSeries: ("blue" | "oficial")[];
  view: HistoricalChartView;
  loading?: boolean;
}

const dateLabel = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "UTC",
});

const fullDateLabel = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const formatDate = (value: string) =>
  dateLabel.format(new Date(`${value}T00:00:00.000Z`));

const formatDay = (value: string) =>
  fullDateLabel.format(new Date(`${value}T00:00:00.000Z`));

const longDayLabel = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** ArgentinaDatos' page for the per-casa closes the chart reads (`/v1/cotizaciones/dolares/{casa}`), which carry Ámbito's quotes. */
const HISTORY_SOURCE_URL =
  "https://argentinadatos.com/docs/operations/get-cotizaciones-dolares-casa";
/** "2 de diciembre de 2026", as the other figure tiles write their dates. */
const formatLongDay = (value: string) =>
  longDayLabel.format(new Date(`${value}T00:00:00.000Z`));

const formatPeso = (value: number) => `$${formatAmount(value)}`;

const formatPercent = (value: number) =>
  `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value)}%`;

const formatPoints = (value: number) =>
  `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(value)} pp`;

const QUOTE_SERIES: readonly HistorySeries[] = [
  {
    key: "blue",
    label: "Blue",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
  {
    key: "oficial",
    label: "Oficial",
    stroke: "var(--color-text-200)",
    textClassName: "text-text-200",
  },
];

const GAP_SERIES: readonly HistorySeries[] = [
  {
    key: "gap",
    label: "Brecha Blue",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
];

type GapSummary = ReturnType<typeof gapPeriodChange>;

interface GapTileProps {
  label: string;
  /** `undefined` while loading, `null` when there is no figure. */
  value: string | null | undefined;
  /** Colours a negative figure, as the chart's own scale does. */
  negative?: boolean;
  detail: string;
}

/** The same tile as the other figures above a chart, rendering the same lines in every state so the chart below never moves. */
const GapTile = ({ label, value, negative = false, detail }: GapTileProps) => (
  <div className="stack-2 border border-base-700 bg-base-900/75 p-4">
    <p className="font-mono text-label-caps text-text-200 uppercase">{label}</p>
    {value === undefined ? (
      <>
        <Skeleton className="mx-auto h-lh w-28 text-data-display" />
        <Skeleton className="mx-auto h-lh w-48 text-data-label" />
      </>
    ) : (
      <>
        <p
          className={`text-center font-mono text-data-display ${negative ? "text-red-text-400" : "text-text-100"}`}
        >
          {value ?? "s/d"}
        </p>
        <p className="min-h-lh text-center font-mono text-data-label text-text-400">
          {detail}
        </p>
      </>
    )}
  </div>
);

interface GapSummaryBlockProps {
  /** `null` while loading or when the period has no comparable closes. */
  summary: GapSummary;
  loading?: boolean;
}

/** The two figures above the gap chart. */
const GapSummaryBlock = ({
  summary,
  loading = false,
}: GapSummaryBlockProps) => {
  const change = summary?.change ?? null;

  return (
    <div className="grid gap-4 pb-5 sm:grid-cols-2">
      <GapTile
        label="Última brecha del período"
        value={
          loading ? undefined : summary ? formatPercent(summary.last.gap) : null
        }
        negative={summary !== null && summary.last.gap < 0}
        detail={summary ? formatLongDay(summary.last.fecha) : ""}
      />
      <GapTile
        label="Cambio entre cierres disponibles"
        value={
          loading ? undefined : change === null ? null : formatPoints(change)
        }
        negative={change !== null && change < 0}
        detail={
          summary && change !== null
            ? `Desde el ${formatLongDay(summary.first.fecha)}`
            : ""
        }
      />
    </div>
  );
};

/** Stands in for the plotting area when there is nothing to draw, so the card keeps its height. */
const PlotUnavailable = ({ children }: { children: ReactNode }) => (
  <div className="flex h-64 w-full items-center justify-center px-4">
    {children}
  </div>
);

interface PlotFallbackProps {
  /** Set when a series could not be queried at all; it replaces the message about the missing data. */
  notice: string | null;
  message: string;
}

/** The one shape a missing plot takes in both views. */
const PlotFallback = ({ notice, message }: PlotFallbackProps) => (
  <PlotUnavailable>
    {notice ? (
      <UnavailableNotice>{notice}</UnavailableNotice>
    ) : (
      <p className="max-w-prose text-center text-body-sm text-text-200">
        {message}
      </p>
    )}
  </PlotUnavailable>
);

const HistoricalExchangeChart = ({
  points,
  asOf,
  failedSeries,
  view,
  loading = false,
}: HistoricalExchangeChartProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = chartPeriodFromSearchParam(searchParams.get("period"));

  useEffect(() => {
    const raw = searchParams.get("period");

    if (
      raw !== null &&
      !CHART_PERIODS.includes(Number(raw) as (typeof CHART_PERIODS)[number])
    ) {
      const next = new URLSearchParams(searchParams);
      next.set("period", "30");
      setSearchParams(next, { replace: true, preventScrollReset: true });
    }
  }, [searchParams, setSearchParams]);

  const periodPoints = historyForCalendarDays(points, period, asOf);
  const gapPoints = historicalGap(periodPoints);
  const gapSummary = gapPeriodChange(gapPoints);
  const hasBlue = periodPoints.some((point) => point.blue !== null);
  const hasOficial = periodPoints.some((point) => point.oficial !== null);

  /**
   * One decision for the plotting area, shared by both views: draw it, or explain why it is missing.
   * `no-gap` is the gap view's own case — points exist but no date has both series.
   */
  const plotState =
    view === "gap"
      ? gapSummary !== null
        ? "ready"
        : periodPoints.length > 0
          ? "no-gap"
          : "empty"
      : periodPoints.length > 0
        ? "ready"
        : "empty";

  const failedSeriesNotice =
    failedSeries.length === 2
      ? "No fue posible consultar los cierres históricos de Blue y Oficial."
      : `No fue posible consultar los cierres históricos de ${failedSeries[0] === "blue" ? "Blue" : "Oficial"}.`;

  const plotFailureNotice = failedSeries.length > 0 ? failedSeriesNotice : null;

  const plotMessage =
    plotState === "no-gap"
      ? "No hay cierres Blue y Oficial para una misma fecha en este período."
      : "La fuente no informó cierres históricos para este período.";

  const quotesNote =
    !hasBlue && !failedSeries.includes("blue")
      ? "No hay cierres Blue disponibles para este período."
      : !hasOficial && !failedSeries.includes("oficial")
        ? "No hay cierres Oficial disponibles para este período."
        : null;

  const selectPeriod = (nextPeriod: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("period", String(nextPeriod));
    setSearchParams(next, { preventScrollReset: true });
  };

  // The selector stays in place once the source failed: there is no other period to try.
  const periodToggle = (
    <Segmented
      label="Período del gráfico"
      options={CHART_PERIODS.map((option) => ({
        value: option,
        label: `${option} días`,
      }))}
      selected={period}
      disabled={loading || failedSeries.length === 2}
      onSelect={selectPeriod}
    />
  );

  const series = view === "gap" ? GAP_SERIES : QUOTE_SERIES;

  // Search opens at the heading; the bordered section around it carries the highlight.
  const borderClassName = useAnchorHighlight("historical-chart-title");

  return (
    <section
      className={`border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="historical-chart-title"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="stack-2">
          <h2
            id="historical-chart-title"
            className="font-heading text-headline-md text-text-100"
          >
            {view === "gap" ? "Brecha histórica" : "Evolución histórica"}
          </h2>
          <p className="max-w-2xl text-body-sm text-text-300">
            {view === "gap"
              ? "Brecha entre cierres de venta Blue y Oficial."
              : "Precio de venta en pesos argentinos."}
          </p>
        </div>

        {/* Names the view it switches to; both labels keep one width, so the title beside them wraps alike in either view. */}
        <ReservedWidth
          alternatives={[
            <Button key="other" variant="outline" size="sm" tabIndex={-1}>
              {view === "gap" ? "Brecha" : "Evolución"}
            </Button>,
          ]}
        >
          <Button
            href={`?view=${view === "gap" ? "quotes" : "gap"}&period=${period}`}
            preventScrollReset
            variant="outline"
            size="sm"
          >
            {view === "gap" ? "Evolución" : "Brecha"}
          </Button>
        </ReservedWidth>
      </div>

      {/* The gap figures grow in and out with the view, so the chart and the page below glide instead of jumping. */}
      <Collapse open={view === "gap"}>
        <GapSummaryBlock summary={gapSummary} loading={loading} />
      </Collapse>

      {loading ? (
        <>
          <HistoryLegend series={series} controls={periodToggle} />
          <ChartSkeleton lines={view === "gap" ? 1 : 2} />
        </>
      ) : plotState === "ready" ? (
        view === "gap" ? (
          <HistoryChart
            points={gapPoints.map((point) => ({
              x: point.fecha,
              values: { gap: point.gap },
            }))}
            series={GAP_SERIES}
            formatValue={formatPercent}
            formatX={formatDay}
            formatTick={formatDate}
            caption="Brecha Blue por fecha"
            xHeader="Fecha"
            controls={periodToggle}
          />
        ) : (
          <HistoryChart
            points={periodPoints.map((point) => ({
              x: point.fecha,
              values: { blue: point.blue, oficial: point.oficial },
            }))}
            series={QUOTE_SERIES}
            formatValue={formatPeso}
            formatX={formatDay}
            formatTick={formatDate}
            caption="Cierres de venta Blue y Oficial por fecha"
            xHeader="Fecha"
            controls={periodToggle}
          />
        )
      ) : (
        <>
          {/* The legend's line stays, so the fallback takes the plot's place and nothing below moves. */}
          <HistoryLegend series={series} controls={periodToggle} muted />
          <PlotFallback notice={plotFailureNotice} message={plotMessage} />
        </>
      )}

      {/* The footer renders in every state. A note that appears once the data has loaded takes its left slot, so it moves neither the plot nor the page; a failed series outranks one without closes. */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        <span className="flex min-h-lh items-center">
          {plotState === "ready" && plotFailureNotice ? (
            <UnavailableStatus className="leading-none">
              {plotFailureNotice}
            </UnavailableStatus>
          ) : view === "quotes" && plotState === "ready" && quotesNote ? (
            <span>{quotesNote}</span>
          ) : null}
        </span>
        <a
          href={HISTORY_SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
        >
          Ver los cierres en ArgentinaDatos
          <ExternalLinkIcon />
        </a>
      </div>
    </section>
  );
};

export { HistoricalExchangeChart };
