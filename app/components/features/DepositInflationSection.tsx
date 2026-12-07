import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";

import { Acronym } from "~/components/ui/Acronym";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import { UnavailableStatus } from "~/components/ui/UnavailableNotice";
import { Skeleton } from "~/components/ui/Skeleton";
import {
  fieldLabelClassName,
  helperClassName,
  inputClassName,
  mainResultClassName,
} from "~/components/ui/input-styles";
import {
  simulateDeposit,
  type DepositInflationComparison,
} from "~/lib/deposit-inflation";
import { indicatorSourceUrl } from "~/lib/indicators";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

interface DepositInflationSectionProps {
  comparisons: DepositInflationComparison[] | null;
}

const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

const percent = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

const signedPercent = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

const monthLabel = new Intl.DateTimeFormat("es-AR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const dateLabel = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

const formatMonth = (month: string) =>
  monthLabel.format(new Date(`${month}-01T12:00:00.000Z`));

const formatDate = (date: string) =>
  dateLabel.format(new Date(`${date}T12:00:00.000Z`));

const linkClassName =
  "w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline";

interface RatesRow {
  nominal: string;
  inflation: string;
  real: string;
  realNegative: boolean;
}

interface DepositInflationViewProps {
  loading?: boolean;
  /** The amount and month controls, or their disabled stand-ins. */
  fields: ReactNode;
  finalAmount: ReactNode;
  purchasingPower: ReactNode;
  /** The month's rates, read into the results' helper lines; `null` reads `s/d` there. */
  rates: RatesRow | null;
  /** The footer's line: the reference rate's date, or the status that explains why there is nothing to show, short enough to keep the links beside it. */
  meta: ReactNode;
}

/** The comparison's one layout, shared by every state, so the section keeps the populated geometry while loading or without data. */
const DepositInflationView = ({
  loading = false,
  fields,
  finalAmount,
  purchasingPower,
  rates,
  meta,
}: DepositInflationViewProps) => {
  const borderClassName = useAnchorHighlight("depositos-e-inflacion");

  const figure = (value: ReactNode) =>
    loading ? <Skeleton className="h-8 w-36" /> : value;

  // Set tight, so the monospace figures do not grow the line they sit in, which would make a line with figures taller than one with `s/d`.
  const rate = (value: string | undefined, className = "") => (
    <span className={`font-mono leading-none ${className}`}>
      {value ?? "s/d"}
    </span>
  );

  // Each result's line reads the rate it comes from: the nominal return makes the final balance, and inflation turns it into purchasing power, whose gap to the amount is the real return.
  const helper = (text: ReactNode) => (
    <p className={`${helperClassName} min-h-[2lh] xl:min-h-lh`}>
      {loading ? <Skeleton className="h-lh w-3/4" /> : text}
    </p>
  );

  return (
    <section
      id="depositos-e-inflacion"
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="deposit-inflation-title"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          Análisis histórico · 30 días
        </p>
        <h2
          id="deposit-inflation-title"
          className="font-heading text-headline-md text-text-100"
        >
          Depósito e inflación
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          Simulación para un mes calendario de 30 días con datos publicados.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">{fields}</div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <span className={fieldLabelClassName}>Saldo final simulado</span>
          <output
            className={`${mainResultClassName} text-primary-text-100`}
            aria-live="polite"
          >
            {figure(finalAmount)}
          </output>
          {helper(<>Retorno nominal de {rate(rates?.nominal)} en 30 días.</>)}
        </div>
        <div className="min-w-0">
          <span className={fieldLabelClassName}>
            Poder de compra equivalente
          </span>
          <output
            className={`${mainResultClassName} text-text-100`}
            aria-live="polite"
          >
            {figure(purchasingPower)}
          </output>
          {helper(
            <>
              Con una inflación de {rate(rates?.inflation)}: retorno real de{" "}
              {rate(
                rates?.real,
                rates?.realNegative ? "text-red-text-400" : "",
              )}
              .
            </>,
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
        {/* One line box in every state: the amber status is set tighter than the date it replaces, so the footer keeps its height. */}
        <span className="flex min-h-lh items-center">
          {/* An inline wrapper, so the space after the acronym survives: a flex container drops spaces at the edges of its items. */}
          {loading ? <Skeleton className="h-3 w-64" /> : <span>{meta}</span>}
        </span>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <a
            href={indicatorSourceUrl("deposits-30-days")}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            Serie de depósitos a 30 días
            <ExternalLinkIcon />
          </a>
          <a
            href={indicatorSourceUrl("inflation-monthly")}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            Serie de inflación mensual
            <ExternalLinkIcon />
          </a>
        </div>
      </div>
    </section>
  );
};

/** The controls, disabled, for the states without anything to compare: they keep their place and the footer explains the state. */
const DisabledFields = () =>
  ["Monto simulado en ARS", "Mes de referencia"].map((label, index) => (
    <label key={label} className="block min-w-0 p-0">
      <span className={fieldLabelClassName}>{label}</span>
      {index === 0 ? (
        <input type="number" disabled className={inputClassName} />
      ) : (
        <select disabled className={`${inputClassName} themed-select`}>
          <option value="" />
        </select>
      )}
    </label>
  ));

export const DepositInflationLoading = () => (
  <DepositInflationView
    loading
    fields={<DisabledFields />}
    finalAmount={null}
    purchasingPower={null}
    rates={null}
    meta={null}
  />
);

export const DepositInflationSection = ({
  comparisons,
}: DepositInflationSectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const available = comparisons ?? [];

  const urlMonth = available.some(
    (item) => item.month === searchParams.get("depositMonth"),
  )
    ? searchParams.get("depositMonth")!
    : (available.at(-1)?.month ?? "");

  const [selectedMonth, setSelectedMonth] = useState(urlMonth);

  const [amountText, setAmountText] = useState(
    searchParams.get("depositAmount") ?? "100000",
  );

  useEffect(() => {
    setSelectedMonth(urlMonth);
  }, [urlMonth]);

  useEffect(() => {
    setAmountText(searchParams.get("depositAmount") ?? "100000");
  }, [searchParams.get("depositAmount")]);

  const updateUrl = (amount: string, month: string) => {
    if (
      searchParams.get("depositAmount") === amount &&
      searchParams.get("depositMonth") === month
    )
      return;

    const next = new URLSearchParams(searchParams);
    next.set("depositAmount", amount);
    next.set("depositMonth", month);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const selected = available.find((item) => item.month === selectedMonth);
  const amount = amountText.trim() === "" ? Number.NaN : Number(amountText);
  const estimate = selected ? simulateDeposit(amount, selected) : null;

  if (!comparisons || !available.length)
    return (
      <DepositInflationView
        fields={<DisabledFields />}
        finalAmount="s/d"
        purchasingPower="s/d"
        rates={null}
        meta={
          <UnavailableStatus className="leading-none">
            {!comparisons
              ? "No fue posible consultar las series."
              : "No hay meses comparables publicados."}
          </UnavailableStatus>
        }
      />
    );

  return (
    <DepositInflationView
      fields={
        <>
          <label className="block min-w-0 p-0">
            <span className={fieldLabelClassName}>Monto simulado en ARS</span>
            <input
              type="number"
              inputMode="decimal"
              min="0.01"
              step="any"
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              onBlur={() => updateUrl(amountText, selectedMonth)}
              className={inputClassName}
            />
          </label>
          <label className="block min-w-0 p-0">
            <span className={fieldLabelClassName}>Mes de referencia</span>
            <select
              value={selectedMonth}
              onChange={(event) => {
                setSelectedMonth(event.target.value);
                updateUrl(amountText, event.target.value);
              }}
              className={`${inputClassName} themed-select`}
            >
              {available.map((item) => (
                <option key={item.month} value={item.month}>
                  {formatMonth(item.month)}
                </option>
              ))}
            </select>
          </label>
        </>
      }
      finalAmount={estimate ? pesos.format(estimate.finalAmount) : "s/d"}
      purchasingPower={
        estimate ? pesos.format(estimate.initialMonthPurchasingPower) : "s/d"
      }
      rates={
        selected
          ? {
              nominal: `${signedPercent.format(selected.nominalReturnPercent)}%`,
              inflation: `${percent.format(selected.inflation)}%`,
              real: `${signedPercent.format(selected.realReturnPercent)}%`,
              realNegative: selected.realReturnPercent < 0,
            }
          : null
      }
      meta={
        selected && estimate ? (
          <>
            <Acronym term="TNA" /> de referencia del{" "}
            {formatDate(selected.rateDate)}
          </>
        ) : (
          <UnavailableStatus className="leading-none">
            Introduzca un monto mayor que cero.
          </UnavailableStatus>
        )
      }
    />
  );
};
