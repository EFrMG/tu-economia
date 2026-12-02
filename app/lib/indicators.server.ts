import { z } from "zod";
import {
  loadRows,
  snapshotHealth,
  type SnapshotEnv,
  type SnapshotSource,
} from "~/lib/source-snapshots.server";
import { withUpstreamTimeout } from "~/lib/upstream-timeout.server";
import type { SourceHealth } from "~/lib/exchange-rates.server";
import {
  INDICATOR_DEFINITIONS,
  type IndicatorPoint,
  type IndicatorResult,
} from "~/lib/indicators";
import {
  buildInflationExpectations,
  type InflationExpectations,
} from "~/lib/inflation-expectations";
import {
  buildDollarInUva,
  monthEndPairs,
  type DollarInUva,
} from "~/lib/dollar-uva";

const BCRA_BASE = "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias";

const COUNTRY_RISK_URL =
  "https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo";

/** The catalogue category that holds every BCRA series the cards show; filtering by it keeps the latest values to one request. */
const BCRA_CATEGORY = "Principales Variables";

const REQUEST_TIMEOUT_MS = 8_000;

/** The largest page the BCRA serves; a larger `limit` answers 400. */
const BCRA_PAGE_SIZE = 3_000;

/** Bounds a history's subrequests: the deposit rate since 2000 needs three pages. */
const BCRA_MAX_PAGES = 4;

const INFLATION_VARIABLE = 27;
const ANNUAL_INFLATION_VARIABLE = 28;
const EXPECTED_INFLATION_VARIABLE = 29;
const DEPOSITS_VARIABLE = 12;
const WHOLESALE_DOLLAR_VARIABLE = 5;
const UVA_VARIABLE = 31;

/**
 * The current REM starts with the survey of June 2016, where the BCRA's REM workbook starts too. Series `29` also carries an earlier survey (2004 to 2012) followed by a gap; it is left out.
 */
const EXPECTED_INFLATION_FROM = "2016-06-01";

/** The first month a REM forecast is about: the first survey, of June 2016, forecast June 2017. Earlier year-on-year inflation has nothing to be compared with. */
const ANNUAL_INFLATION_FROM = "2017-06-01";

/** The first UVA value; the wholesale dollar (series `5`, since 2002) is read from the same day. */
const DOLLAR_IN_UVA_FROM = "2016-03-31";

/** The deposit-vs-inflation comparison covers the months since 2000; the BCRA series starts in 1985. */
const DEPOSIT_HISTORY_FROM = "2000-01-01";

const isoDate = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .transform((value) => value.slice(0, 10));

const pointSchema = z.object({ fecha: isoDate, valor: z.number().finite() });

const catalogueSchema = z.object({ results: z.array(z.unknown()) });

const catalogueRowSchema = z.object({
  idVariable: z.number().int(),
  ultFechaInformada: isoDate,
  ultValorInformado: z.number().finite(),
});

/** A value of one BCRA series: a catalogue row's latest value, or a point of a history saved together with other series. */
interface VariablePoint extends IndicatorPoint {
  variable: number;
}

const seriesPageSchema = z.object({
  metadata: z.object({
    resultset: z.object({ count: z.number().int().nonnegative() }),
  }),
  results: z.array(
    z.object({ idVariable: z.number().int(), detalle: z.array(pointSchema) }),
  ),
});

export function getIndicatorSourceHealth(): {
  bcra: SourceHealth;
  countryRisk: SourceHealth;
} {
  return {
    bcra: snapshotHealth("bcra:"),
    countryRisk: snapshotHealth("country-risk@"),
  };
}

/** One GET whose payload `parse` validates. */
function fetchParsed<T>(
  url: string,
  label: string,
  parse: (payload: unknown) => T,
): Promise<T> {
  return withUpstreamTimeout(REQUEST_TIMEOUT_MS, async (signal) => {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      signal,
    });

    if (!response.ok)
      throw new Error(`${label} respondió con ${response.status}.`);

    return parse(await response.json());
  });
}

/** Repeated dates collapse to one point and the series is returned oldest first. */
function normalizePoints(
  points: { fecha: string; valor: number }[],
): IndicatorPoint[] {
  const byDate = new Map(
    points.map((point) => [
      point.fecha,
      { date: point.fecha, value: point.valor },
    ]),
  );

  return [...byDate.values()].sort((left, right) =>
    left.date.localeCompare(right.date),
  );
}

/**
 * Reads the catalogue's latest value per series. A malformed row only drops its own series,
 * so one invalid series leaves the other cards visible.
 */
async function fetchLatestValues(): Promise<VariablePoint[]> {
  const params = new URLSearchParams({
    categoria: BCRA_CATEGORY,
    limit: String(BCRA_PAGE_SIZE),
  });

  const label = "El catálogo del BCRA";

  return fetchParsed(`${BCRA_BASE}?${params}`, label, (payload) => {
    const latest = new Map<number, VariablePoint>();

    for (const row of catalogueSchema.parse(payload).results) {
      const parsed = catalogueRowSchema.safeParse(row);
      if (!parsed.success) continue;

      latest.set(parsed.data.idVariable, {
        variable: parsed.data.idVariable,
        date: parsed.data.ultFechaInformada,
        value: parsed.data.ultValorInformado,
      });
    }

    if (!latest.size) throw new Error(`${label} no incluyó valores.`);

    return [...latest.values()];
  });
}

async function fetchSeriesPage(
  variable: number,
  offset: number,
  from?: string,
) {
  const params = new URLSearchParams({
    limit: String(BCRA_PAGE_SIZE),
    offset: String(offset),
  });

  if (from) params.set("desde", from);

  const label = `La serie ${variable} del BCRA`;

  return fetchParsed(`${BCRA_BASE}/${variable}?${params}`, label, (payload) => {
    const page = seriesPageSchema.parse(payload);

    const series = page.results.find(
      (result) => result.idVariable === variable,
    );

    if (!series) throw new Error(`${label} no incluyó la variable pedida.`);

    return { count: page.metadata.resultset.count, points: series.detalle };
  });
}

/** Reads the first page, then the remaining pages in parallel; a series longer than the page budget fails rather than truncating. */
async function fetchSeriesHistory(
  variable: number,
  from?: string,
): Promise<IndicatorPoint[]> {
  const first = await fetchSeriesPage(variable, 0, from);
  const pages = Math.ceil(first.count / BCRA_PAGE_SIZE);

  if (pages > BCRA_MAX_PAGES)
    throw new Error(
      `La serie ${variable} del BCRA requiere ${pages} páginas; el máximo es ${BCRA_MAX_PAGES}.`,
    );

  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
      fetchSeriesPage(variable, (index + 1) * BCRA_PAGE_SIZE, from),
    ),
  );

  const points = normalizePoints(
    [first, ...rest].flatMap((page) => page.points),
  );

  if (!points.length)
    throw new Error(`La serie ${variable} del BCRA no incluyó valores.`);

  return points;
}

async function fetchCountryRisk(): Promise<IndicatorPoint> {
  return fetchParsed(COUNTRY_RISK_URL, "El riesgo país", (payload) => {
    const point = pointSchema.parse(payload);

    return { date: point.fecha, value: point.valor };
  });
}

const storedPointSchema = z.object({
  date: z.iso.date(),
  value: z.number().finite(),
});

/** The BCRA catalogue's latest value per series, refreshed by the daily cron like every source here; see `SCHEDULED_SOURCES`. */
export const BCRA_LATEST_SOURCE: SnapshotSource<VariablePoint> = {
  key: "bcra:latest@1",
  schema: storedPointSchema.extend({ variable: z.number().int() }),
  fetchRows: fetchLatestValues,
};

const tagged = (variable: number, points: IndicatorPoint[]) =>
  points.map((point): VariablePoint => ({ variable, ...point }));

const isDollarOrUva = (row: VariablePoint) =>
  row.variable === WHOLESALE_DOLLAR_VARIABLE || row.variable === UVA_VARIABLE;

/**
 * The wholesale dollar and the UVA on the last day of each month that has both, oldest first.
 * With a previous copy, only the month of its latest sample is asked again (one page each instead of about 6,500 daily rows), and the earlier months are kept.
 */
async function fetchDollarAndUvaSamples(
  previous: VariablePoint[] = [],
): Promise<VariablePoint[]> {
  const kept = previous.filter(isDollarOrUva);

  const latest = kept.reduce<string | null>(
    (last, row) => (last === null || row.date > last ? row.date : last),
    null,
  );

  const from = latest ? `${latest.slice(0, 7)}-01` : DOLLAR_IN_UVA_FROM;

  const [dollar, uva] = await Promise.all([
    fetchSeriesHistory(WHOLESALE_DOLLAR_VARIABLE, from),
    fetchSeriesHistory(UVA_VARIABLE, from),
  ]);

  const samples = monthEndPairs(dollar, uva);

  if (!samples.length)
    throw new Error("El dólar mayorista y la UVA no comparten fechas.");

  return [
    ...kept.filter((row) => row.date < from),
    ...samples.flatMap(({ date, dollar: dollarValue, uva: uvaValue }) => [
      { variable: WHOLESALE_DOLLAR_VARIABLE, date, value: dollarValue },
      { variable: UVA_VARIABLE, date, value: uvaValue },
    ]),
  ];
}

/**
 * The monthly histories, in one copy and one refresh slot (the cron's slots are full; see `SCHEDULED_SOURCES`): monthly, year-on-year and the REM's expected inflation, and the wholesale dollar and the UVA sampled once a month.
 * A failure in any series keeps the whole previous copy, so the series never come from different days.
 */
export const MONTHLY_HISTORY_SOURCE: SnapshotSource<VariablePoint> = {
  key: "bcra:history:monthly@1",
  schema: storedPointSchema.extend({ variable: z.number().int() }),
  fetchRows: async (_env, _now, previous) => {
    const [monthly, annual, expected, dollarAndUva] = await Promise.all([
      fetchSeriesHistory(INFLATION_VARIABLE),
      fetchSeriesHistory(ANNUAL_INFLATION_VARIABLE, ANNUAL_INFLATION_FROM),
      fetchSeriesHistory(EXPECTED_INFLATION_VARIABLE, EXPECTED_INFLATION_FROM),
      fetchDollarAndUvaSamples(previous),
    ]);

    return [
      ...tagged(INFLATION_VARIABLE, monthly),
      ...tagged(ANNUAL_INFLATION_VARIABLE, annual),
      ...tagged(EXPECTED_INFLATION_VARIABLE, expected),
      ...dollarAndUva,
    ];
  },
};

export const DEPOSIT_HISTORY_SOURCE: SnapshotSource<IndicatorPoint> = {
  key: `bcra:history:${DEPOSITS_VARIABLE}@1`,
  schema: storedPointSchema,
  fetchRows: () => fetchSeriesHistory(DEPOSITS_VARIABLE, DEPOSIT_HISTORY_FROM),
};

export const COUNTRY_RISK_SOURCE: SnapshotSource<IndicatorPoint> = {
  key: "country-risk@1",
  schema: storedPointSchema,
  fetchRows: async () => [await fetchCountryRisk()],
};

/** Shares the validated inflation history between the purchasing-power and deposit calculators and the inflation resource. */
export const getMonthlyInflationHistory = (env: SnapshotEnv) =>
  monthlySeries(env, INFLATION_VARIABLE);

/** One series of the monthly copy, oldest first. A copy without it fails, so a page shows the series as unavailable instead of empty. */
async function monthlySeries(
  env: SnapshotEnv,
  variable: number,
): Promise<IndicatorPoint[]> {
  const rows = await loadRows(MONTHLY_HISTORY_SOURCE, env);

  const points = rows.flatMap((row) =>
    row.variable === variable ? [{ date: row.date, value: row.value }] : [],
  );

  if (!points.length)
    throw new Error(`La copia mensual no incluye la serie ${variable}.`);

  return points;
}

/** Each REM forecast of year-on-year inflation against the inflation INDEC later measured for the same month. */
export async function getInflationExpectations(
  env: SnapshotEnv,
): Promise<InflationExpectations> {
  const [expected, actual] = await Promise.all([
    monthlySeries(env, EXPECTED_INFLATION_VARIABLE),
    monthlySeries(env, ANNUAL_INFLATION_VARIABLE),
  ]);

  return buildInflationExpectations(expected, actual);
}

/** How many UVA one wholesale dollar bought at the end of each month since the UVA began. */
export async function getDollarInUva(env: SnapshotEnv): Promise<DollarInUva> {
  const [dollar, uva] = await Promise.all([
    monthlySeries(env, WHOLESALE_DOLLAR_VARIABLE),
    monthlySeries(env, UVA_VARIABLE),
  ]);

  return buildDollarInUva(dollar, uva);
}

export const getDepositRateHistory = (env: SnapshotEnv) =>
  loadRows(DEPOSIT_HISTORY_SOURCE, env);

/** The BCRA catalogue and the country-risk series fail independently, and a missing BCRA row only blanks its own card. */
export async function getIndicators(
  env: SnapshotEnv,
): Promise<IndicatorResult[]> {
  const [latest, countryRisk] = await Promise.all([
    loadRows(BCRA_LATEST_SOURCE, env).catch(() => []),
    loadRows(COUNTRY_RISK_SOURCE, env).catch(() => []),
  ]);

  const point = (variable: number | null): IndicatorPoint | null => {
    if (variable === null) return countryRisk[0] ?? null;

    const row = latest.find((value) => value.variable === variable);

    return row ? { date: row.date, value: row.value } : null;
  };

  return INDICATOR_DEFINITIONS.map(({ id, bcraVariable }) => ({
    id,
    point: point(bcraVariable),
  }));
}
