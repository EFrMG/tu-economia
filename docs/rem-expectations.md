# Expected monthly inflation (REM)

`/precios` shows the month-by-month inflation path that the latest Relevamiento de Expectativas de Mercado (REM) expects as the "Mensual" view of its "Inflación esperada" section (`#expectativas-inflacion`, `?view=monthly`; the "Interanual" view is the expected-against-observed comparison in [market-data.md](market-data.md)): a chart of the last 12 months of measured inflation followed by the survey's median.

Each forecast month INDEC has not published yet lists the 25th to 75th percentile range in its tooltip and the chart's screen-reader table, and is drawn with a hollow dot; a measured month shows the observed value instead of the range.

## Source

The BCRA's REM workbook, `https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-historico.xlsx`, linked from `https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/`. Its name is fixed and each publication replaces it.

Its sheet "Base de Datos Completa" has every survey since June 2016 in long format, one row per survey, variable, reference and period, with the columns `Fecha de pronóstico` (an Excel date, the day the survey closed), `Variable`, `Referencia`, `Período`, `Mediana`, `Promedio`, `Desvío`, `Máximo`, `Mínimo`, `Percentil 90`, `Percentil 75`, `Percentil 25`, `Percentil 10` and `Cantidad de participantes`. Besides inflation it covers core inflation, the dollar, BADLAR and TAMAR, GDP, unemployment, exports, imports and the primary fiscal result; only headline inflation is read today.

The BCRA surveys analysts over the last days of each month and publishes the results early in the next one. The survey asks for the monthly inflation of its own month and the six after it, so the October 2026 survey (closed 2026-10-30) runs from October 2026 to April 2027. Its first month or two are usually measured by INDEC before the next survey appears; the page shows both values for them.

## Why the data is built ahead of time

The workbook is 1.6 MB compressed and about 9 MB of XML, well beyond a Worker invocation's CPU time. `scripts/build-rem-expectations.py` reads it with the standard library (`zipfile` and `xml.etree`) and writes `app/lib/rem-expectations.generated.json`, which only `inflation-path.server.ts` imports. The page calls no upstream for the path, so it has no `/api-status` row; the measured inflation beside it is the monthly series `27` the page already loads (see [market-data.md](market-data.md)), and when that fails the chart keeps the expected line, with the range on every forecast month.

## Rules

The script fails, and writes nothing, when:

- the sheet is missing, or its header row differs in any way from the 14 columns above;
- a date or period is not an Excel date, a period is not the first of a month, or the newest survey is dated after today;
- the newest survey is more than 75 days old (`MAX_SURVEY_AGE_DAYS`): a survey is normally 35 to 40 days old when the next one appears, so this means a missed publication or a changed file;
- the newest survey has fewer than 6 months of headline monthly inflation (`Variable` "Precios minoristas (IPC nivel general; INDEC)", `Referencia` "var. % mensual"), or its months are not consecutive;
- a median or quartile is outside −10 % to 100 %, the median is outside its quartiles, or the participant count is not a positive whole number.

It also refuses any part of the workbook that declares a DTD or exceeds 50 MB once decompressed, and a download over 20 MB. Values are rounded to two decimals; the file has no build date, so it changes only when a new survey arrives.

## Refreshing

The `Refresh REM` workflow (`.github/workflows/refresh-rem.yml`) runs the script every day from the 2nd to the 12th at 21:00 UTC, and on demand.

The BCRA publishes on no fixed day (the October 2026 survey on 5 November, the fourth business day).

```sh
python3 -I scripts/build-rem-expectations.py
```

If the BCRA refuses the machine running the script, download the workbook another way (from a browser, for instance) and pass it with `--input-file`:

```sh
python3 -I scripts/build-rem-expectations.py --input-file ~/Descargas/relevamiento-expectativas-mercado-historico.xlsx
```

Commit `app/lib/rem-expectations.generated.json` and run `pnpm test`.
