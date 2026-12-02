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
  DOLLAR_UVA_RECENT_YEARS,
  DOLLAR_UVA_YEARS_PARAM,
  dollarUvaPointsForYears,
  dollarUvaSummary,
  dollarUvaYearsFromParam,
  formatDollarUvaAxis,
  formatDollarUvaDay,
  formatDollarUvaDifference,
  formatDollarUvaMonth,
  formatDollarUvaPesos,
  formatDollarUvaRatio,
  formatDollarUvaTick,
  type DollarInUva,
  type DollarUvaPoint,
} from "~/lib/dollar-uva";
import { BCRA_SERIES_URL } from "~/lib/indicators";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

const SERIES: readonly HistorySeries[] = [
  {
    key: "ratio",
    label: "UVA por dólar",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
  {
    key: "average",
    label: "Promedio de la serie",
    stroke: "var(--color-text-200)",
    textClassName: "text-text-200",
  },
];

const RANGES = [
  { years: null, label: "Serie completa" },
  {
    years: DOLLAR_UVA_RECENT_YEARS,
    label: `Últimos ${DOLLAR_UVA_RECENT_YEARS} años`,
  },
] as const;

const SOURCES = [
  { label: "Serie del dólar mayorista", href: `${BCRA_SERIES_URL}/5` },
  { label: "Serie UVA", href: `${BCRA_SERIES_URL}/31` },
] as const;

/** The average is the whole series', so the shorter range shows the same reference line. */
const chartPoints = (points: DollarUvaPoint[], average: number | null) =>
  points.map((point): HistoryPoint => ({
    x: point.date,
    values: { ratio: point.ratio, average },
  }));

interface TileProps {
  label: string;
  /** `undefined` while loading, `null` when unavailable. */
  value: string | null | undefined;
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
          {value ?? "s/d"}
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

interface DollarInUvaSectionProps {
  /** `undefined` while loading, `null` when the series could not be read. */
  data?: DollarInUva | null;
}

const DollarInUvaSection = ({ data }: DollarInUvaSectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const years = dollarUvaYearsFromParam(
    searchParams.get(DOLLAR_UVA_YEARS_PARAM),
  );

  const loading = data === undefined;
  const points = data?.points ?? [];
  const summary = dollarUvaSummary(points);
  const visible = dollarUvaPointsForYears(points, years);

  const selectYears = (value: number | null) => {
    const next = new URLSearchParams(searchParams);

    if (value === null) next.delete(DOLLAR_UVA_YEARS_PARAM);
    else next.set(DOLLAR_UVA_YEARS_PARAM, String(value));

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
  const borderClassName = useAnchorHighlight("dolar-en-uva");

  const tileValue = (value: string | null | undefined) =>
    loading ? undefined : (value ?? null);

  return (
    <section
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="dolar-en-uva"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          Dólar mayorista · <Acronym term="UVA" /> · BCRA
        </p>
        <h2
          id="dolar-en-uva"
          className="font-heading text-headline-md text-text-100"
        >
          Dólar medido en UVA
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          Cuántas UVA podía comprar un dólar mayorista al cierre de cada mes. La
          UVA sigue a la inflación, de modo que la serie muestra el poder de
          compra del dólar en pesos constantes, frente a su promedio.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Tile
          label="UVA por dólar"
          value={tileValue(
            summary && formatDollarUvaRatio(summary.latest.ratio),
          )}
          detail={summary ? formatDollarUvaDay(summary.latest.date) : ""}
          note={
            summary
              ? `Dólar ${formatDollarUvaPesos(summary.latest.dollar)} · UVA ${formatDollarUvaPesos(summary.latest.uva)}`
              : ""
          }
        />
        <Tile
          label="Frente al promedio"
          value={tileValue(
            summary && formatDollarUvaDifference(summary.difference),
          )}
          detail={
            summary
              ? `Promedio ${formatDollarUvaRatio(summary.average)} por dólar`
              : ""
          }
          note={
            summary
              ? `Cierres mensuales desde ${formatDollarUvaMonth(summary.since)}`
              : ""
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
            points={chartPoints(visible, summary?.average ?? null)}
            series={SERIES}
            formatValue={formatDollarUvaRatio}
            formatAxis={formatDollarUvaAxis}
            formatX={formatDollarUvaDay}
            formatTick={formatDollarUvaTick}
            caption="UVA que compraba un dólar mayorista al cierre de cada mes, y el promedio de la serie"
            xHeader="Fecha"
            fromZero
            controls={rangeToggle}
          />
        ) : (
          <>
            {/* The legend's line stays, so the notice takes the plot's place and nothing below moves. */}
            <HistoryLegend series={SERIES} controls={rangeToggle} muted />
            <div className="flex h-64 w-full items-center justify-center px-4">
              <UnavailableNotice>
                No fue posible consultar el dólar mayorista y la UVA del BCRA en
                este momento.
              </UnavailableNotice>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        {SOURCES.map(({ label, href }) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
          >
            {label}
            <ExternalLinkIcon />
          </a>
        ))}
      </div>
    </section>
  );
};

export { DollarInUvaSection };
