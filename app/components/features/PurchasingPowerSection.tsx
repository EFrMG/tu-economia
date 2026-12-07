import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";

import { Acronym } from "~/components/ui/Acronym";
import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import { UnavailableStatus } from "~/components/ui/UnavailableNotice";
import { Skeleton } from "~/components/ui/Skeleton";
import {
  fieldLabelClassName,
  inputClassName,
  resultClassName,
} from "~/components/ui/input-styles";
import { indicatorSourceUrl, type IndicatorPoint } from "~/lib/indicators";
import { calculatePurchasingPower } from "~/lib/purchasing-power";
import { useAnchorHighlight } from "~/lib/use-anchor-highlight";

interface PurchasingPowerSectionProps {
  history: IndicatorPoint[] | null;
}

const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

const percent = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

const monthLabel = new Intl.DateTimeFormat("es-AR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const formatMonth = (month: string) =>
  monthLabel.format(new Date(`${month}-01T12:00:00.000Z`));

const linkClassName =
  "w-fit text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline";

interface PurchasingPowerViewProps {
  loading?: boolean;
  /** The amount and month controls, or their disabled stand-ins. */
  fields: ReactNode;
  /** The month the equivalent amount is expressed in, the latest published. */
  latestMonth: string | null;
  result: ReactNode;
  /** The sentence that reads the result, or the status that explains why there is none. */
  sentence: ReactNode;
}

/** The calculator's one layout, shared by every state, so the section keeps the populated geometry while loading or without a usable history. */
const PurchasingPowerView = ({
  loading = false,
  fields,
  latestMonth,
  result,
  sentence,
}: PurchasingPowerViewProps) => {
  const borderClassName = useAnchorHighlight("poder-adquisitivo");

  return (
    <section
      id="poder-adquisitivo"
      className={`stack-6 border bg-surface-950 p-4 motion-safe:transition-colors sm:p-5 ${borderClassName}`}
      aria-labelledby="purchasing-power-title"
      aria-busy={loading || undefined}
    >
      <div className="stack-2">
        <p className="font-mono text-label-caps text-text-200 uppercase">
          Análisis histórico · <Acronym term="IPC" />
        </p>
        <h2
          id="purchasing-power-title"
          className="font-heading text-headline-md text-text-100"
        >
          Poder adquisitivo
        </h2>
        <p className="max-w-2xl text-body-sm text-text-300">
          Equivalencia de un monto anterior según la inflación publicada.
        </p>
      </div>

      <div className="stack-4">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 xl:items-end">
          {fields}
          <div className="min-w-0 md:col-span-2 xl:col-span-1">
            <span className={fieldLabelClassName}>
              Monto equivalente
              {latestMonth ? ` · ${formatMonth(latestMonth)}` : ""}
            </span>
            <output
              className={`${resultClassName} text-primary-text-100`}
              aria-live="polite"
            >
              {loading ? <Skeleton className="h-5 w-28" /> : result}
            </output>
          </div>
        </div>

        {/* Four lines on a phone and two from `md`, in every state, as the sentence wraps. */}
        <div className="min-h-[4lh] text-body-sm text-text-300 md:min-h-[2lh]">
          {loading ? (
            <>
              <Skeleton className="h-lh w-full max-w-xl" />
              <Skeleton className="h-lh w-1/2" />
            </>
          ) : (
            <p>{sentence}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 border-t border-base-700 pt-4 font-mono text-data-label text-text-400">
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
    </section>
  );
};

/** The controls, disabled, for the states without a usable history: they keep their place and the sentence line explains the state. */
const DisabledFields = () =>
  ["Monto original en ARS", "Mes de origen"].map((label, index) => (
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

export const PurchasingPowerLoading = () => (
  <PurchasingPowerView
    loading
    fields={<DisabledFields />}
    latestMonth={null}
    result={null}
    sentence={null}
  />
);

export const PurchasingPowerSection = ({
  history,
}: PurchasingPowerSectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const months = [
    ...new Set(history?.map((point) => point.date.slice(0, 7)) ?? []),
  ].sort();

  const latestMonth = months.at(-1);
  const eligibleMonths = months.filter((month) => month < (latestMonth ?? ""));
  const defaultMonth = eligibleMonths.at(-12) ?? eligibleMonths[0] ?? "";

  const urlMonth = eligibleMonths.includes(searchParams.get("ppFrom") ?? "")
    ? searchParams.get("ppFrom")!
    : defaultMonth;

  const [selectedMonth, setSelectedMonth] = useState(urlMonth);

  const [amountText, setAmountText] = useState(
    searchParams.get("ppAmount") ?? "100000",
  );

  useEffect(() => {
    setSelectedMonth(urlMonth);
  }, [urlMonth]);

  useEffect(() => {
    setAmountText(searchParams.get("ppAmount") ?? "100000");
  }, [searchParams.get("ppAmount")]);

  const updateUrl = (amount: string, month: string) => {
    if (
      searchParams.get("ppAmount") === amount &&
      searchParams.get("ppFrom") === month
    )
      return;

    const next = new URLSearchParams(searchParams);
    next.set("ppAmount", amount);
    next.set("ppFrom", month);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const amount = amountText.trim() === "" ? Number.NaN : Number(amountText);

  const result = selectedMonth
    ? calculatePurchasingPower(amount, selectedMonth, history ?? [])
    : null;

  if (!history || !eligibleMonths.length)
    return (
      <PurchasingPowerView
        fields={<DisabledFields />}
        latestMonth={latestMonth ?? null}
        result="s/d"
        sentence={
          <UnavailableStatus>
            {!history
              ? "No fue posible consultar el historial de inflación."
              : "Se necesitan al menos dos meses publicados para realizar esta comparación."}
          </UnavailableStatus>
        }
      />
    );

  return (
    <PurchasingPowerView
      fields={
        <>
          <label className="block min-w-0 p-0">
            <span className={fieldLabelClassName}>Monto original en ARS</span>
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
            <span className={fieldLabelClassName}>Mes de origen</span>
            <select
              value={selectedMonth}
              onChange={(event) => {
                setSelectedMonth(event.target.value);
                updateUrl(amountText, event.target.value);
              }}
              className={`${inputClassName} themed-select`}
            >
              {eligibleMonths.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </select>
          </label>
        </>
      }
      latestMonth={latestMonth ?? null}
      result={result ? pesos.format(result.adjustedAmount) : "s/d"}
      sentence={
        result ? (
          <>
            {pesos.format(amount)} de {formatMonth(result.fromMonth)} conserva
            aproximadamente el {percent.format(result.retainedPercent)}% de su
            poder de compra si se mantiene como efectivo hasta{" "}
            {formatMonth(result.throughMonth)}.
          </>
        ) : (
          <UnavailableStatus>
            {Number.isFinite(amount) && amount > 0
              ? "No hay una secuencia mensual completa para calcular este período."
              : "Introduzca un monto mayor que cero para realizar la estimación."}
          </UnavailableStatus>
        )
      }
    />
  );
};
