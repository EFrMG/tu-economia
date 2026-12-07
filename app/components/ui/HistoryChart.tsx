import type { ReactNode } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

export interface HistorySeries {
  key: string;
  label: string;
  /** A palette CSS variable for the line, such as `var(--color-primary-500)`. */
  stroke: string;
  /** The text utility for the series' label in the legend and tooltip. */
  textClassName: string;
}

export interface HistoryPoint {
  x: string;
  /** One value per series key; `null` leaves a gap. */
  values: Record<string, number | null>;
  /** Lines shown under the values in the tooltip, such as a provisional mark; a point with any is drawn with a hollow dot. */
  remarks?: readonly string[];
  /** The low and high ends of the chart's band at this point; absent or `null` leaves the band open. */
  range?: readonly [number, number] | null;
}

/** A shaded range drawn under the lines from each point's `range`, such as the middle half of a survey's answers; it is named in the legend. */
export interface HistoryBand {
  label: string;
  /** A palette CSS variable; the band takes it at low opacity. */
  fill: string;
  textClassName: string;
}

/** The band as a legend entry, for a section that renders the legend on its own while the chart loads. */
export const bandLegend = (band: HistoryBand): HistorySeries => ({
  key: "range",
  label: band.label,
  stroke: band.fill,
  textClassName: band.textClassName,
});

interface HistoryChartProps {
  points: HistoryPoint[];
  series: readonly HistorySeries[];
  formatValue: (value: number) => string;
  /** The value axis' labels; `formatValue` when omitted. */
  formatAxis?: (value: number) => string;
  /** The full period label, for the tooltip and the accessible table. */
  formatX: (x: string) => string;
  formatTick: (x: string) => string;
  /** Caption and first column of the screen-reader table. */
  caption: string;
  xHeader: string;
  /** Starts the value axis at zero, for rates whose size matters as much as their movement. */
  fromZero?: boolean;
  /** A horizontal line at this value, such as zero for a change that can be negative; hidden while the value axis does not reach it. */
  referenceY?: number;
  /** Options that change what the plot shows, such as its period, placed on the legend's line. */
  controls?: ReactNode;
  band?: HistoryBand;
  className?: string;
}

interface HistoryLegendProps {
  series: readonly HistorySeries[];
  controls?: ReactNode;
  /** Mutes every label when the plot has no data, so the line keeps its place without promising a chart. */
  muted?: boolean;
  /** Series with no values in the plot; their labels are muted, so the line still states what the plot contains. */
  emptyKeys?: readonly string[];
}

/**
 * The series labels, with the chart's options at the end of the same line.
 * A section renders it on its own while the chart loads or is unavailable, so the plot below never moves.
 */
const HistoryLegend = ({
  series,
  controls,
  muted = false,
  emptyKeys = [],
}: HistoryLegendProps) => (
  <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <div
      className="flex flex-wrap gap-x-4 gap-y-2"
      role="group"
      aria-label="Series del gráfico"
    >
      {series.map((entry) => (
        <span
          key={entry.key}
          className={`font-mono text-data-label ${muted || emptyKeys.includes(entry.key) ? "text-text-400" : entry.textClassName}`}
        >
          {entry.label}
        </span>
      ))}
    </div>
    {controls ? <div className="ml-auto">{controls}</div> : null}
  </div>
);

type ChartRow = Record<
  string,
  string | number | null | readonly string[] | readonly [number, number]
> & {
  x: string;
  remarks: readonly string[];
};

const remarksOf = (payload: TooltipContentProps["payload"]) => {
  const row = payload?.[0]?.payload as ChartRow | undefined;

  return row?.remarks ?? [];
};

interface HistoryTooltipProps
  extends
    TooltipContentProps,
    Pick<HistoryChartProps, "series" | "formatValue" | "formatX"> {}

const HistoryTooltip = ({
  active,
  label,
  payload,
  series,
  formatValue,
  formatX,
}: HistoryTooltipProps) => {
  if (!active || typeof label !== "string") return null;

  const values = new Map(payload?.map((entry) => [entry.dataKey, entry.value]));

  return (
    <div className="stack-2 border border-base-700 bg-surface-900 px-3 py-2">
      <p className="font-mono text-data-label text-text-200">
        {formatX(label)}
      </p>
      <div>
        {series.map((entry) => {
          const value = values.get(entry.key);

          return (
            <p
              key={entry.key}
              className={`font-mono text-data-label ${entry.textClassName}`}
            >
              {entry.label}:{" "}
              {typeof value === "number" ? formatValue(value) : "s/d"}
            </p>
          );
        })}
      </div>
      {remarksOf(payload).map((remark) => (
        <p
          key={remark}
          className="max-w-64 text-body-sm leading-snug text-text-400"
        >
          {remark}
        </p>
      ))}
    </div>
  );
};

/** A line chart of a dated series, with its legend, a tooltip per point and the same values as a table for screen readers. */
const HistoryChart = ({
  points,
  series,
  formatValue,
  formatX,
  formatTick,
  caption,
  xHeader,
  formatAxis = formatValue,
  fromZero = false,
  referenceY,
  controls,
  band,
  className = "h-64",
}: HistoryChartProps) => {
  const rows: ChartRow[] = points.map((point) => ({
    ...point.values,
    x: point.x,
    remarks: point.remarks ?? [],
    range: point.range ?? null,
  }));

  const counts = new Map(
    series.map((entry) => [
      entry.key,
      points.filter((point) => point.values[entry.key] != null).length,
    ]),
  );

  const emptyKeys = series.flatMap((entry) =>
    counts.get(entry.key) === 0 ? [entry.key] : [],
  );

  return (
    <div>
      <HistoryLegend
        series={band ? [...series, bandLegend(band)] : series}
        controls={controls}
        emptyKeys={
          band && !points.some((point) => point.range)
            ? [...emptyKeys, "range"]
            : emptyKeys
        }
      />

      <div className={`w-full ${className}`} aria-hidden="true">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 320, height: 256 }}
        >
          <ComposedChart
            data={rows}
            margin={{ top: 8, right: 24, left: 0, bottom: 0 }}
            accessibilityLayer={false}
          >
            <CartesianGrid
              stroke="var(--color-base-700)"
              strokeDasharray="2 4"
              vertical={false}
            />
            {referenceY === undefined ? null : (
              <ReferenceLine y={referenceY} stroke="var(--color-base-700)" />
            )}
            <XAxis
              dataKey="x"
              tickFormatter={formatTick}
              stroke="var(--color-text-400)"
              tickLine={false}
              axisLine={false}
              minTickGap={28}
              tick={{ fontFamily: "var(--font-mono)", fontSize: 11 }}
            />
            <YAxis
              domain={fromZero ? [0, "auto"] : ["auto", "auto"]}
              tickFormatter={formatAxis}
              stroke="var(--color-text-400)"
              tickLine={false}
              axisLine={false}
              width="auto"
              tick={{ fontFamily: "var(--font-mono)", fontSize: 11 }}
            />
            <Tooltip
              content={(props) => (
                <HistoryTooltip
                  {...props}
                  series={series}
                  formatValue={formatValue}
                  formatX={formatX}
                />
              )}
              cursor={{ stroke: "var(--color-base-700)", strokeWidth: 1 }}
              isAnimationActive={false}
            />
            {band ? (
              <Area
                type="monotone"
                dataKey="range"
                name={band.label}
                stroke="none"
                fill={band.fill}
                fillOpacity={0.18}
                activeDot={false}
                isAnimationActive={false}
                connectNulls={false}
              />
            ) : null}
            {series.map((entry) => (
              <Line
                key={entry.key}
                type="monotone"
                dataKey={entry.key}
                name={entry.label}
                stroke={entry.stroke}
                strokeWidth={2}
                // A point with remarks is hollow; a series' only point gets a dot, since a line needs two.
                dot={({ cx, cy, payload, index, value }) =>
                  cx == null || cy == null || value == null ? (
                    <g key={index} />
                  ) : (payload as ChartRow).remarks.length > 0 ? (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={3.5}
                      fill="var(--color-surface-950)"
                      stroke={entry.stroke}
                      strokeWidth={2}
                    />
                  ) : counts.get(entry.key) === 1 ? (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={3}
                      fill={entry.stroke}
                    />
                  ) : (
                    <g key={index} />
                  )
                }
                activeDot={{ r: 3, fill: entry.stroke }}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* `sr-only` goes on a wrapper: a table ignores its 1px height and overflow clip, so its rows would still extend the page's scroll area. */}
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">{xHeader}</th>
              {series.map((entry) => (
                <th key={entry.key} scope="col">
                  {entry.label}
                </th>
              ))}
              <th scope="col">Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.x}>
                <th scope="row">{formatX(point.x)}</th>
                {series.map((entry) => {
                  const value = point.values[entry.key];

                  return (
                    <td key={entry.key}>
                      {value == null ? "s/d" : formatValue(value)}
                    </td>
                  );
                })}
                <td>{point.remarks?.join(" ") ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export { HistoryChart, HistoryLegend };
