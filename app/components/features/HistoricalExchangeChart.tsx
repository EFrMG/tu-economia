import { useEffect, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";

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
import { Skeleton } from "~/components/ui/Skeleton";
import { ChartSkeleton } from "~/components/ui/ChartSkeleton";
import {
  HistoryChart,
  HistoryLegend,
  type HistorySeries,
} from "~/components/ui/HistoryChart";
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

interface GapSummaryBlockProps {
  /** `null` while loading or when the period has no comparable closes. */
  summary: GapSummary;
  loading?: boolean;
}

/**
 * The two metrics above the gap chart. The block renders the same three lines in every state so the section below it never moves: values, skeletons, or reserved "s/d" lines.
 */
const GapSummaryBlock = ({
  summary,
  loading = false,
}: GapSummaryBlockProps) => (
  <div className="mb-4 grid gap-4 border-b border-base-700 pb-4 sm:grid-cols-2">
    <div>
      <p className="font-mono text-label-caps text-text-200 uppercase">
        Última brecha del período
      </p>
      {loading ? (
        <>
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3 w-20" />
        </>
      ) : (
        <>
          <p
            className={`font-mono text-data-display ${summary && summary.last.gap < 0 ? "text-red-text-400" : "text-text-100"}`}
          >
            {summary ? formatPercent(summary.last.gap) : "s/d"}
          </p>
          <p className="min-h-[0.75rem] font-mono text-data-label text-text-400">
            {summary ? formatDate(summary.last.fecha) : ""}
          </p>
        </>
      )}
    </div>
    <div>
      <p className="font-mono text-label-caps text-text-200 uppercase">
        Cambio entre cierres disponibles
      </p>
      {loading ? (
        <>
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3 w-20" />
        </>
      ) : (
        <>
          <p
            className={`font-mono text-data-display ${summary?.change != null && summary.change < 0 ? "text-red-text-400" : "text-text-100"}`}
          >
            {summary?.change === null || summary?.change === undefined
              ? "s/d"
              : formatPoints(summary.change)}
          </p>
          <p className="min-h-[0.75rem] font-mono text-data-label text-text-400">
            {summary
              ? `${formatDate(summary.first.fecha)} a ${formatDate(summary.last.fecha)}`
              : ""}
          </p>
        </>
      )}
    </div>
  </div>
);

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
      <div className="mb-5">
        <h2
          id="historical-chart-title"
          className="font-heading text-headline-md text-text-100"
        >
          {view === "gap" ? "Brecha histórica" : "Evolución histórica"}
        </h2>
        <p className="mt-1 text-body-sm text-text-200">
          {view === "gap"
            ? "Brecha entre cierres de venta Blue y Oficial."
            : "Precio de venta en pesos argentinos."}
        </p>
        {/* From `sm` up this status line is reserved in every state, so a partial failure explains itself without pushing the plot down. On mobile an empty reserved line would only add space, so it collapses until there is a notice. */}
        <p className="mt-1 min-h-[1.5em] text-body-sm max-sm:empty:hidden">
          {plotState === "ready" && plotFailureNotice ? (
            <UnavailableStatus>{plotFailureNotice}</UnavailableStatus>
          ) : null}
        </p>
      </div>

      {view === "gap" ? (
        <GapSummaryBlock summary={gapSummary} loading={loading} />
      ) : null}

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

      {view === "quotes" && plotState === "ready" && quotesNote ? (
        <p className="mt-3 ml-auto text-right text-body-sm text-text-400">
          {quotesNote}
        </p>
      ) : null}

      <div className="mt-5 flex justify-end border-t border-base-700 pt-4">
        <Link
          to={`?view=${view === "gap" ? "quotes" : "gap"}&period=${period}`}
          preventScrollReset
          className="block w-fit font-mono text-data-label text-primary-text-100 focus-visible:outline-none hocus:underline"
        >
          {view === "gap"
            ? "Ver cotizaciones históricas"
            : "Ver brecha histórica"}
        </Link>
      </div>
    </section>
  );
};

export { HistoricalExchangeChart };
