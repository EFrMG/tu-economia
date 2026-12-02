import type { ReactNode } from "react";

import { Acronym } from "~/components/ui/Acronym";
import {
  HistoryChart,
  HistoryLegend,
  type HistoryPoint,
  type HistorySeries,
} from "~/components/ui/HistoryChart";
import {
  UnavailableFigureLine,
  UnavailableNotice,
} from "~/components/ui/UnavailableNotice";
import { Skeleton } from "~/components/ui/Skeleton";
import { ChartSkeleton } from "~/components/ui/ChartSkeleton";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import {
  ACTIVITY_CSV_URL,
  ACTIVITY_METHOD_URL,
  activityRateDifference,
  formatActivityChange,
  formatActivityMonth,
  formatActivityShortMonth,
  type ActivityObservation,
  type EconomicActivity,
} from "~/lib/economic-activity";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";
import { formatReleaseDate, nextRelease } from "~/lib/indec-calendar";

interface EconomicActivitySectionProps {
  /** `undefined` while loading, `null` when the series could not be read. */
  activity?: EconomicActivity | null;
}

const activityValueColor = (value: number | null) =>
  value === null
    ? "text-text-200"
    : value < 0
      ? "text-red-text-400"
      : value > 0
        ? "text-secondary-text-400"
        : "text-text-100";

const SERIES: readonly HistorySeries[] = [
  {
    key: "yearOverYear",
    label: "Variación interanual",
    stroke: "var(--color-primary-500)",
    textClassName: "text-primary-text-100",
  },
];

const chartPoints = (observations: ActivityObservation[]) =>
  observations.map((point): HistoryPoint => ({
    x: point.date,
    values: { yearOverYear: point.yearOverYear },
  }));

interface ActivityTileProps {
  label: string;
  /** `undefined` while loading, `null` when unavailable. */
  value: number | null | undefined;
  period: ReactNode;
  /** The third line, such as the next release; reserved when empty. */
  note?: ReactNode;
}

/** The same three lines under the label in every state, so the panel never moves. */
const ActivityTile = ({ label, value, period, note }: ActivityTileProps) => (
  <div className="stack-2 border border-base-700 bg-base-900/75 p-4">
    <p className="font-mono text-label-caps text-text-200 uppercase">{label}</p>
    {value === undefined ? (
      <>
        <Skeleton className="mx-auto h-lh w-28 text-data-display" />
        <Skeleton className="mx-auto h-lh w-40 text-data-label" />
        <Skeleton className="mx-auto h-lh w-36 text-data-label" />
      </>
    ) : (
      <>
        <p
          className={`text-center font-mono text-data-display ${activityValueColor(value)}`}
        >
          {formatActivityChange(value)}
        </p>
        <p className="text-center font-mono text-data-label text-text-400">
          {value === null ? <UnavailableFigureLine /> : period}
        </p>
        <p className="min-h-lh text-center font-mono text-data-label text-text-400">
          {note}
        </p>
      </>
    )}
  </div>
);

/** Stands in for the plot when there is nothing to draw, under a muted legend, so the panel keeps its height. */
const PlotUnavailable = ({ children }: { children: ReactNode }) => (
  <>
    <HistoryLegend series={SERIES} muted />
    <div className="flex h-56 w-full items-center justify-center px-4">
      {children}
    </div>
  </>
);

const EconomicActivitySection = ({
  activity,
}: EconomicActivitySectionProps) => {
  const loading = activity === undefined;
  const latest = activity?.latest;
  const observations = activity?.observations ?? [];
  const previous = observations.at(-2);
  const release = nextRelease("emae");

  const difference =
    latest && previous
      ? activityRateDifference(latest.yearOverYear, previous.yearOverYear)
      : null;

  const yearOverYearCount = observations.filter(
    (point) => point.yearOverYear !== null,
  ).length;

  // Search opens at the heading; the bordered section around it carries the highlight.
  const borderClassName = useAnchorHighlight("activity-title");

  const period = latest ? `Período: ${formatActivityMonth(latest.date)}` : null;

  const releaseNote = release
    ? `Próxima publicación: ${formatReleaseDate(release.releaseDate)}`
    : null;

  return (
    <section
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="activity-title"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          <Acronym term="EMAE" /> · INDEC
        </p>
        <h2
          id="activity-title"
          className="font-heading text-headline-md text-text-100"
        >
          Actividad económica
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          Evolución mensual de la actividad económica. Las comparaciones
          interanual y mensual usan series diferentes.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <ActivityTile
          label="Variación interanual · serie original"
          value={loading ? undefined : (latest?.yearOverYear ?? null)}
          period={period}
          note={releaseNote}
        />
        <ActivityTile
          label="Variación mensual · desestacionalizada"
          value={loading ? undefined : (latest?.monthOverMonth ?? null)}
          period={period}
        />
      </div>

      {/* Two lines in every state (three on a phone), as the sentence wraps; they stay empty when there is no earlier month to compare with. */}
      {loading ? (
        <div className="min-h-[3lh] text-body-sm md:min-h-[2lh]">
          <Skeleton className="h-lh w-full max-w-xl" />
          <Skeleton className="h-lh w-1/2" />
        </div>
      ) : (
        <p className="min-h-[3lh] text-body-sm text-text-300 md:min-h-[2lh]">
          {difference && previous
            ? `La variación interanual ${difference}. Referencia anterior: ${formatActivityMonth(previous.date)}.`
            : null}
        </p>
      )}

      <div className="border-t border-base-700 pt-4">
        {loading ? (
          <>
            <HistoryLegend series={SERIES} />
            <ChartSkeleton className="h-56" />
          </>
        ) : yearOverYearCount > 0 ? (
          <HistoryChart
            points={chartPoints(observations)}
            series={SERIES}
            formatValue={formatActivityChange}
            formatAxis={(value) => `${value}%`}
            formatX={formatActivityMonth}
            formatTick={formatActivityShortMonth}
            caption={`Variación interanual del EMAE, últimos ${observations.length} meses`}
            xHeader="Mes"
            referenceY={0}
            className="h-56"
          />
        ) : (
          <PlotUnavailable>
            {latest ? (
              <p className="max-w-prose text-center text-body-sm text-text-200">
                La serie no informa variaciones interanuales para trazar.
              </p>
            ) : (
              <UnavailableNotice>
                No fue posible consultar la serie de actividad económica en este
                momento.
              </UnavailableNotice>
            )}
          </PlotUnavailable>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        <a
          href={ACTIVITY_METHOD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
        >
          Ver metodología del EMAE
          <ExternalLinkIcon />
        </a>
        <a
          href={ACTIVITY_CSV_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline"
        >
          Descargar serie publicada
          <ExternalLinkIcon />
        </a>
      </div>
    </section>
  );
};

/** The panel while its data streams in. */
const ActivityLoading = () => <EconomicActivitySection />;

export { ActivityLoading, EconomicActivitySection };
