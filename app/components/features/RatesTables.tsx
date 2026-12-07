import { useState, type MouseEvent, type ReactNode } from "react";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import { Form, Link, useLocation, useSubmit } from "react-router";

import {
  Unavailable,
  figureClassName,
  fullRowClassName,
  headBaseClassName,
  headClassName,
  rowClassName,
  stickyClassName,
  TableFrame,
} from "~/components/features/EquityTables";
import { Acronym } from "~/components/ui/Acronym";
import { Button } from "~/components/ui/Button";
import { Checkbox } from "~/components/ui/Checkbox";
import {
  fieldLabelClassName as labelClassName,
  inputClassName as fieldClassName,
} from "~/components/ui/input-styles";
import { HorizontalScroll } from "~/components/ui/HorizontalScroll";
import { ReservedWidth } from "~/components/ui/ReservedWidth";
import {
  CARD_SEGMENTS,
  COMPARE_PARAM,
  DEFAULT_RATES_PANEL,
  LOAN_BENEFICIARIES,
  LOAN_PROFILES,
  LOAN_TERMS,
  MORTGAGE_DESTINATIONS,
  MORTGAGE_TERMS,
  PROVINCES,
  RATES_PANELS,
  formatPesos,
  formatRate,
  formatRatesDate,
  formatShare,
  formatTerm,
  isRatesPanel,
  isUnusuallyLowCft,
  labelOf,
  ratesSearch,
  type CardFilters,
  type CardProduct,
  type LenderRow,
  type LoanFilters,
  type LoanProduct,
  type MortgageFilters,
  type MortgageProduct,
  type RatesFilters,
  type RatesPage,
  type RatesPanelId,
} from "~/lib/transparency-rates";

const tabClassName =
  "font-mono text-label-caps shrink-0 border-b-2 px-2 sm:px-4 py-3 uppercase motion-safe:transition-colors focus-visible:outline-none";

const textCellClassName =
  "px-4 text-left text-body-sm whitespace-nowrap text-text-300";

const headLeftClassName = `${headBaseClassName} text-left`;

const linkClassName =
  "text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline";

/** The `?panel=` switch. It reads the URL itself, so it is correct in the page and its error state. Switching panels drops the other panel's filters. */
export const RatesPanelSwitch = () => {
  const location = useLocation();
  const requested = new URLSearchParams(location.search).get("panel");
  const active = isRatesPanel(requested) ? requested : DEFAULT_RATES_PANEL;

  return (
    <nav aria-label="Paneles de Tasas" className="border-b border-base-700">
      <HorizontalScroll fade="base" className="flex overflow-y-hidden">
        {RATES_PANELS.map((item) => (
          <Link
            key={item.id}
            to={`?panel=${item.id}`}
            aria-current={item.id === active ? "page" : undefined}
            preventScrollReset
            className={`${tabClassName} ${item.id === active ? "border-primary-500 text-primary-text-100" : "border-transparent text-text-200 hocus:bg-surface-900/80 hocus:text-text-100"}`}
          >
            {item.label}
          </Link>
        ))}
      </HorizontalScroll>
    </nav>
  );
};

interface SelectFieldProps {
  name: string;
  label: string;
  value: string;
  /** The empty option, which removes the filter. */
  anyLabel: string;
  options: readonly { value: string; label: string }[];
}

/** Submits its form on change; the form's button applies it without JavaScript. `key` remounts it when the URL changes the value. */
const SelectField = ({
  name,
  label,
  value,
  anyLabel,
  options,
}: SelectFieldProps) => {
  const submit = useSubmit();

  return (
    <label className="block min-w-0 p-0">
      <span className={labelClassName}>{label}</span>
      <select
        key={value}
        name={name}
        defaultValue={value}
        onChange={(event) =>
          submit(event.currentTarget.form, { preventScrollReset: true })
        }
        className={`${fieldClassName} themed-select`}
      >
        <option value="">{anyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
};

const provinceOptions = PROVINCES.map(({ id, label }) => ({
  value: id,
  label,
}));

interface FilterFormProps {
  panel: RatesPanelId;
  children: ReactNode;
  /** Whether any filter is set, which offers to remove them all. */
  filtered: boolean;
  /** Two fields take half the row from `xl`, centered, so they keep the width of the four-field form's fields. */
  compact?: boolean;
}

/** A GET form, so the filters live in the URL and the page works without JavaScript. Applying filters returns to page 1. */
const FilterForm = ({
  panel,
  children,
  filtered,
  compact = false,
}: FilterFormProps) => (
  <Form method="get" preventScrollReset className="stack-4">
    <input type="hidden" name="panel" value={panel} />
    <div
      className={`grid gap-4 sm:grid-cols-2 ${compact ? "xl:mx-auto xl:w-1/2" : "xl:grid-cols-4"}`}
    >
      {children}
    </div>
    <div className="flex flex-wrap items-center justify-center gap-4">
      <Button type="submit" variant="outline" size="sm">
        Aplicar
      </Button>
      {filtered ? (
        <Link
          to={`?panel=${panel}`}
          preventScrollReset
          className={`font-mono text-data-label ${linkClassName}`}
        >
          Quitar filtros
        </Link>
      ) : null}
    </div>
  </Form>
);

export const LoanFilterForm = ({ filters }: { filters: LoanFilters }) => (
  <FilterForm
    panel="prestamos"
    filtered={
      filters.perfil !== null ||
      filters.plazo !== null ||
      filters.monto !== null ||
      filters.provincia !== null
    }
  >
    <SelectField
      name="perfil"
      label="Perfil"
      value={filters.perfil ?? ""}
      anyLabel="Todos los perfiles"
      options={LOAN_PROFILES.map(({ id, label }) => ({ value: id, label }))}
    />
    <SelectField
      name="plazo"
      label="Plazo mínimo"
      value={filters.plazo === null ? "" : String(filters.plazo)}
      anyLabel="Cualquier plazo"
      options={LOAN_TERMS.map((term) => ({
        value: String(term),
        label: `${term} meses`,
      }))}
    />
    <label className="block min-w-0 p-0">
      <span className={labelClassName}>Monto en pesos</span>
      <input
        key={filters.monto ?? ""}
        name="monto"
        inputMode="numeric"
        autoComplete="off"
        placeholder="Cualquier monto"
        defaultValue={filters.monto ?? ""}
        className={fieldClassName}
      />
    </label>
    <SelectField
      name="provincia"
      label="Provincia"
      value={filters.provincia ?? ""}
      anyLabel="Todo el país"
      options={provinceOptions}
    />
  </FilterForm>
);

export const MortgageFilterForm = ({
  filters,
}: {
  filters: MortgageFilters;
}) => (
  <FilterForm
    panel="hipotecarios"
    filtered={
      filters.perfil !== null ||
      filters.destino !== null ||
      filters.plazo !== null ||
      filters.provincia !== null
    }
  >
    <SelectField
      name="perfil"
      label="Perfil"
      value={filters.perfil ?? ""}
      anyLabel="Todos los perfiles"
      options={LOAN_PROFILES.map(({ id, label }) => ({ value: id, label }))}
    />
    <SelectField
      name="destino"
      label="Destino"
      value={filters.destino ?? ""}
      anyLabel="Única o segunda vivienda"
      options={MORTGAGE_DESTINATIONS.map(({ id, label }) => ({
        value: id,
        label,
      }))}
    />
    <SelectField
      name="plazo"
      label="Plazo mínimo"
      value={filters.plazo === null ? "" : String(filters.plazo)}
      anyLabel="Cualquier plazo"
      options={MORTGAGE_TERMS.map((term) => ({
        value: String(term),
        label: formatTerm(term),
      }))}
    />
    <SelectField
      name="provincia"
      label="Provincia"
      value={filters.provincia ?? ""}
      anyLabel="Todo el país"
      options={provinceOptions}
    />
  </FilterForm>
);

export const CardFilterForm = ({ filters }: { filters: CardFilters }) => (
  <FilterForm
    panel="tarjetas"
    filtered={filters.segmento !== null || filters.provincia !== null}
    compact
  >
    <SelectField
      name="segmento"
      label="Segmento"
      value={filters.segmento ?? ""}
      anyLabel="Todos los segmentos"
      options={CARD_SEGMENTS.map(({ id, label }) => ({ value: id, label }))}
    />
    <SelectField
      name="provincia"
      label="Provincia"
      value={filters.provincia ?? ""}
      anyLabel="Todo el país"
      options={provinceOptions}
    />
  </FilterForm>
);

/** The lenders a reader ticked, and how to change them. */
interface LenderSelection {
  codes: ReadonlySet<number>;
  toggle: (code: number) => void;
  /** The comparison form the row checkboxes belong to; they sit in the table, outside it. */
  formId: string;
}

/**
 * The ticked lenders, kept while the reader pages through the table. Arriving at a comparison starts from the compared lenders, returning from it to every row of the same query keeps
 * the ticks, and any other query starts empty. The reset is stored rather than derived, so returning to an earlier query or comparison never restores its old ticks.
 */
const useLenderSelection = (
  panel: RatesPanelId,
  filters: RatesFilters,
  compare: readonly number[] | null,
): LenderSelection => {
  const query = ratesSearch(panel, { ...filters, pagina: 1 }).toString();

  const view = ratesSearch(
    panel,
    { ...filters, pagina: 1 },
    compare,
  ).toString();

  const [selection, setSelection] = useState(() => ({
    query,
    view,
    codes: new Set(compare) as ReadonlySet<number>,
  }));

  let { codes } = selection;

  if (selection.view !== view) {
    if (compare || selection.query !== query) codes = new Set(compare);

    setSelection({ query, view, codes });
  }

  const toggle = (code: number) => {
    const next = new Set(codes);

    if (next.has(code)) next.delete(code);
    else next.add(code);

    setSelection({ query, view, codes: next });
  };

  return { codes, toggle, formId: `${panel}-comparar` };
};

const SHOW_ALL_LABEL = "Mostrar todas";

interface CompareControlProps {
  panel: RatesPanelId;
  filters: RatesFilters;
  data: RatesPage<{ entityCode: number }>;
  selection: LenderSelection;
}

/**
 * "Filtrar" shows only the ticked lenders and "Mostrar todas" returns to every row. The form is a GET form, so it works without JavaScript; it carries the filters, and the
 * lenders ticked on other pages as hidden checked boxes. "Filtrar" stays dimmed and inert until a box in the table is checked, which CSS decides, so it also works before hydration.
 */
const CompareControl = ({
  panel,
  filters,
  data,
  selection,
}: CompareControlProps) => {
  const everyRow = ratesSearch(panel, { ...filters, pagina: 1 });

  if (data.compare)
    return (
      <Button
        href={`?${everyRow}`}
        preventScrollReset
        variant="outline"
        size="sm"
      >
        {SHOW_ALL_LABEL}
      </Button>
    );

  const shown = new Set(data.rows.map((row) => row.best.entityCode));

  return (
    <Form id={selection.formId} method="get" preventScrollReset>
      {[...everyRow].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {[...selection.codes]
        .filter((code) => !shown.has(code))
        .map((code) => (
          <input
            key={code}
            type="checkbox"
            name={COMPARE_PARAM}
            value={code}
            checked
            readOnly
            hidden
            data-compare=""
          />
        ))}
      {/* "Mostrar todas" sets the width, so switching labels never reflows the line; the spare width falls to the button's left. */}
      <ReservedWidth
        alternatives={[
          <Button
            key="all"
            type="button"
            variant="outline"
            size="sm"
            tabIndex={-1}
          >
            {SHOW_ALL_LABEL}
          </Button>,
        ]}
      >
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="pointer-events-none opacity-50 group-has-[[data-compare]:checked]/rates:pointer-events-auto group-has-[[data-compare]:checked]/rates:opacity-100"
          onClick={(event) => {
            // With nothing ticked, the dimmed button stays inert for the keyboard too.
            if (!selection.codes.size) event.preventDefault();
          }}
        >
          Filtrar
        </Button>
      </ReservedWidth>
    </Form>
  );
};

/** Clicking a row toggles it, except on its controls and links, or when the click ends a text selection; the checkbox is the keyboard path. */
const SelectableRow = ({
  code,
  entity,
  matches,
  selection,
  children,
}: {
  code: number;
  entity: string;
  matches: number;
  selection: LenderSelection;
  children: ReactNode;
}) => {
  const selected = selection.codes.has(code);

  const onClick = (event: MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as HTMLElement).closest("a, button, input, label"))
      return;

    if (window.getSelection()?.toString()) return;

    selection.toggle(code);
  };

  return (
    <tr
      className={`${rowClassName} group/row cursor-pointer has-checked:bg-surface-900`}
      onClick={onClick}
    >
      <LenderCell name={entity} matches={matches} />
      <td className="px-2">
        <Checkbox
          name={COMPARE_PARAM}
          value={code}
          form={selection.formId}
          checked={selected}
          onChange={() => selection.toggle(code)}
          aria-label={`Seleccionar ${entity}`}
          data-compare=""
        />
      </td>
      {children}
    </tr>
  );
};

/** The checkbox column's header names it for screen readers only; the boxes explain themselves. */
const SelectHead = () => (
  <th scope="col" className={`${headBaseClassName} px-2`}>
    <span className="sr-only">Selección</span>
  </th>
);

/** The lender stays in view while the figures scroll sideways; its legal name is long, so it is truncated visually only. */
const LenderCell = ({ name, matches }: { name: string; matches: number }) => (
  <th
    scope="row"
    className={`${stickyClassName} px-4 font-normal group-has-checked/row:bg-surface-900`}
  >
    <span
      className="block max-w-36 truncate text-body-sm text-text-100 md:max-w-72"
      title={name}
    >
      {name}
    </span>
    <span className="block font-mono text-data-label text-text-400">
      {matches === 1 ? "1 producto" : `${matches} productos`}
    </span>
  </th>
);

const ProductCell = ({ name }: { name: string }) => (
  <td className={textCellClassName}>
    <span className="block max-w-56 truncate" title={name}>
      {name}
    </span>
  </td>
);

const Figure = ({ value }: { value: string | null }) => (
  <td className={figureClassName}>{value ?? <Unavailable />}</td>
);

const EmptyBody = ({ columns }: { columns: number }) => (
  <tr>
    <td colSpan={columns} className="p-0">
      <p className={`${fullRowClassName} text-body-sm text-text-300`}>
        Ninguna entidad informa productos que cumplan estos filtros.
      </p>
    </td>
  </tr>
);

const pageLinkClassName =
  "flex size-10 items-center justify-center text-headline-md";

/** Without a target, an invisible placeholder keeps the page label from shifting at the first and last page. */
const PageLink = ({
  to,
  label,
  icon,
}: {
  to: string | null;
  label: string;
  icon: ReactNode;
}) =>
  to === null ? (
    <span aria-hidden="true" className={`${pageLinkClassName} invisible`}>
      {icon}
    </span>
  ) : (
    <Link
      to={to}
      aria-label={label}
      className={`${pageLinkClassName} text-primary-text-100 focus-visible:outline-none hocus:bg-surface-900/80`}
    >
      {icon}
    </Link>
  );

interface PaginationProps<Filters extends RatesFilters> {
  panel: RatesPanelId;
  filters: Filters;
  page: number;
  pages: number;
}

const Pagination = <Filters extends RatesFilters>({
  panel,
  filters,
  page,
  pages,
}: PaginationProps<Filters>) => {
  if (pages < 2) return null;

  const href = (pagina: number) =>
    `?${ratesSearch(panel, { ...filters, pagina })}`;

  return (
    <nav
      aria-label="Páginas de entidades"
      className="flex items-center justify-center gap-4"
    >
      <PageLink
        to={page > 1 ? href(page - 1) : null}
        label="Página anterior"
        icon={<MdChevronLeft aria-hidden="true" />}
      />
      <span className="text-body-lg text-text-200">
        Página {page} de {pages}
      </span>
      <PageLink
        to={page < pages ? href(page + 1) : null}
        label="Página siguiente"
        icon={<MdChevronRight aria-hidden="true" />}
      />
    </nav>
  );
};

interface PanelMetaProps {
  builtOn: string;
  lenders: number;
  products: number;
}

const PanelMeta = ({ builtOn, lenders, products }: PanelMetaProps) => (
  <>
    <span>
      {lenders === 1 ? "1 entidad" : `${lenders} entidades`} ·{" "}
      {products === 1 ? "1 producto" : `${products} productos`}
    </span>
    <span>Consulta: {formatRatesDate(builtOn)}</span>
  </>
);

interface PanelData<Product> extends RatesPage<Product> {
  builtOn: string;
}

const LOAN_COLUMNS = 9;

const LoanHead = () => (
  <thead className="border-b border-base-700">
    <tr>
      <th scope="col" className={`${headBaseClassName} ${stickyClassName}`}>
        Entidad
      </th>
      <SelectHead />
      <th scope="col" className={headLeftClassName}>
        Producto
      </th>
      <th scope="col" className={headLeftClassName}>
        Destinatarios
      </th>
      <th scope="col" className={headClassName}>
        <Acronym term="CFT" /> máx.
      </th>
      <th scope="col" className={headClassName}>
        <Acronym term="TEA" /> máx.
      </th>
      <th scope="col" className={headClassName}>
        Plazo máx.
      </th>
      <th scope="col" className={headClassName}>
        Monto
      </th>
      <th scope="col" className={headClassName}>
        Informado
      </th>
    </tr>
  </thead>
);

const LoanRow = ({
  row,
  selection,
}: {
  row: LenderRow<LoanProduct>;
  selection: LenderSelection;
}) => {
  const { best } = row;

  return (
    <SelectableRow
      code={best.entityCode}
      entity={best.entity}
      matches={row.matches}
      selection={selection}
    >
      <ProductCell name={best.product} />
      <td className={textCellClassName}>
        {labelOf(LOAN_BENEFICIARIES, best.beneficiary)}
      </td>
      <td className={figureClassName}>
        {formatRate(best.cft)}
        {isUnusuallyLowCft(best) ? (
          <span className="block font-mono text-data-label text-text-400">
            Valor inusualmente bajo
          </span>
        ) : null}
      </td>
      <Figure value={formatRate(best.tea)} />
      <Figure value={`${best.termMonths} meses`} />
      <Figure
        value={
          best.amountMax > 0
            ? `${formatPesos(best.amountMin)} a ${formatPesos(best.amountMax)}`
            : null
        }
      />
      <Figure value={formatRatesDate(best.date)} />
    </SelectableRow>
  );
};

export const LoanTable = ({
  data,
  filters,
}: {
  data: PanelData<LoanProduct>;
  filters: LoanFilters;
}) => {
  const selection = useLenderSelection("prestamos", filters, data.compare);

  return (
    <TableFrame
      className="group/rates"
      id="prestamos"
      title="Préstamos personales en pesos"
      caption="Por entidad, el préstamo personal en pesos con menor costo financiero total máximo entre los que cumplen los filtros: producto, destinatarios, CFT y TEA máximos, plazo máximo, montos y fecha en que la entidad lo informó."
      meta={
        <>
          <CompareControl
            panel="prestamos"
            filters={filters}
            data={data}
            selection={selection}
          />
          <PanelMeta
            builtOn={data.builtOn}
            lenders={data.lenders}
            products={data.products}
          />
        </>
      }
      loading={false}
      head={<LoanHead />}
      body={
        data.rows.length ? (
          data.rows.map((row) => (
            <LoanRow
              key={row.best.entityCode}
              row={row}
              selection={selection}
            />
          ))
        ) : (
          <EmptyBody columns={LOAN_COLUMNS} />
        )
      }
      notes={
        <>
          <Pagination
            panel="prestamos"
            filters={filters}
            page={data.page}
            pages={data.pages}
          />
          <p>
            El CFT incluye intereses, comisiones, gastos e impuestos; la TEA,
            solo intereses. Ambos son máximos: la tasa ofrecida puede ser menor
            según el perfil de quien solicita el préstamo.
          </p>
        </>
      }
    />
  );
};

const MORTGAGE_COLUMNS = 11;

const MortgageHead = () => (
  <thead className="border-b border-base-700">
    <tr>
      <th scope="col" className={`${headBaseClassName} ${stickyClassName}`}>
        Entidad
      </th>
      <SelectHead />
      <th scope="col" className={headLeftClassName}>
        Producto
      </th>
      <th scope="col" className={headLeftClassName}>
        Destinatarios
      </th>
      <th scope="col" className={headClassName}>
        <Acronym term="CFT" /> máx. sobre <Acronym term="UVA" />
      </th>
      <th scope="col" className={headClassName}>
        <Acronym term="TEA" /> máx. sobre <Acronym term="UVA" />
      </th>
      <th scope="col" className={headClassName}>
        Plazo máx.
      </th>
      <th scope="col" className={headClassName}>
        Financia hasta
      </th>
      <th scope="col" className={headLeftClassName}>
        Destino
      </th>
      <th scope="col" className={headLeftClassName}>
        Tasa
      </th>
      <th scope="col" className={headClassName}>
        Informado
      </th>
    </tr>
  </thead>
);

const RATE_TYPE_LABELS = {
  fija: "Fija",
  variable: "Variable",
  mixta: "Mixta",
} as const;

const MortgageRow = ({
  row,
  selection,
}: {
  row: LenderRow<MortgageProduct>;
  selection: LenderSelection;
}) => {
  const { best } = row;

  return (
    <SelectableRow
      code={best.entityCode}
      entity={best.entity}
      matches={row.matches}
      selection={selection}
    >
      <ProductCell name={best.product} />
      <td className={textCellClassName}>
        {labelOf(LOAN_BENEFICIARIES, best.beneficiary)}
      </td>
      <Figure value={formatRate(best.cft)} />
      <Figure value={formatRate(best.tea)} />
      <Figure value={formatTerm(best.termMonths)} />
      <Figure
        value={
          best.financedShare === null
            ? null
            : `${formatShare(best.financedShare)} de la tasación`
        }
      />
      <td className={textCellClassName}>
        {labelOf(MORTGAGE_DESTINATIONS, best.destination)}
      </td>
      <td className={textCellClassName}>
        {best.rateType ? RATE_TYPE_LABELS[best.rateType] : <Unavailable />}
      </td>
      <Figure value={formatRatesDate(best.date)} />
    </SelectableRow>
  );
};

export const MortgageTable = ({
  data,
  filters,
}: {
  data: PanelData<MortgageProduct>;
  filters: MortgageFilters;
}) => {
  const selection = useLenderSelection("hipotecarios", filters, data.compare);

  return (
    <TableFrame
      className="group/rates"
      id="hipotecarios"
      title="Préstamos hipotecarios UVA"
      caption="Por entidad, el préstamo hipotecario en UVA para comprar vivienda con menor costo financiero total máximo entre los que cumplen los filtros: producto, destinatarios, CFT y TEA máximos sobre el ajuste por UVA, plazo máximo, porcentaje máximo de la tasación que financia, destino, tipo de tasa y fecha en que la entidad lo informó."
      meta={
        <>
          <CompareControl
            panel="hipotecarios"
            filters={filters}
            data={data}
            selection={selection}
          />
          <PanelMeta
            builtOn={data.builtOn}
            lenders={data.lenders}
            products={data.products}
          />
        </>
      }
      loading={false}
      head={<MortgageHead />}
      body={
        data.rows.length ? (
          data.rows.map((row) => (
            <MortgageRow
              key={row.best.entityCode}
              row={row}
              selection={selection}
            />
          ))
        ) : (
          <EmptyBody columns={MORTGAGE_COLUMNS} />
        )
      }
      notes={
        <>
          <Pagination
            panel="hipotecarios"
            filters={filters}
            page={data.page}
            pages={data.pages}
          />
          <p>
            El capital de estos préstamos se ajusta por la Unidad de Valor
            Adquisitivo, que se actualiza con la inflación; el CFT y la TEA se
            suman a ese ajuste. El CFT incluye intereses, comisiones, gastos e
            impuestos; la TEA, solo intereses. Ambos son máximos: la tasa
            ofrecida puede ser menor según el perfil de quien solicita el
            préstamo.
          </p>
          <p>
            Varias entidades reservan su menor tasa a quienes cobran el sueldo
            en ellas; el filtro Perfil muestra la oferta para cada caso.
          </p>
        </>
      }
    />
  );
};

const CARD_COLUMNS = 9;

const CardHead = () => (
  <thead className="border-b border-base-700">
    <tr>
      <th scope="col" className={`${headBaseClassName} ${stickyClassName}`}>
        Entidad
      </th>
      <SelectHead />
      <th scope="col" className={headLeftClassName}>
        Tarjeta
      </th>
      <th scope="col" className={headLeftClassName}>
        Segmento
      </th>
      <th scope="col" className={headClassName}>
        <Acronym term="TEA" /> financiación
      </th>
      <th scope="col" className={headClassName}>
        <Acronym term="TEA" /> adelanto
      </th>
      <th scope="col" className={headClassName}>
        Comisión mensual
      </th>
      <th scope="col" className={headClassName}>
        Renovación anual
      </th>
      <th scope="col" className={headClassName}>
        Informado
      </th>
    </tr>
  </thead>
);

const CardRow = ({
  row,
  selection,
}: {
  row: LenderRow<CardProduct>;
  selection: LenderSelection;
}) => {
  const { best } = row;

  return (
    <SelectableRow
      code={best.entityCode}
      entity={best.entity}
      matches={row.matches}
      selection={selection}
    >
      <ProductCell name={best.product} />
      <td className={textCellClassName}>
        {labelOf(CARD_SEGMENTS, best.segment) ?? <Unavailable />}
      </td>
      <Figure value={formatRate(best.financingTea)} />
      <Figure
        value={
          best.cashAdvanceTea === null ? null : formatRate(best.cashAdvanceTea)
        }
      />
      <Figure
        value={
          best.maintenanceFee === null ? null : formatPesos(best.maintenanceFee)
        }
      />
      <Figure
        value={best.renewalFee === null ? null : formatPesos(best.renewalFee)}
      />
      <Figure value={formatRatesDate(best.date)} />
    </SelectableRow>
  );
};

export const CardTable = ({
  data,
  filters,
}: {
  data: PanelData<CardProduct>;
  filters: CardFilters;
}) => {
  const selection = useLenderSelection("tarjetas", filters, data.compare);

  return (
    <TableFrame
      className="group/rates"
      id="tarjetas"
      title="Tarjetas de crédito"
      caption="Por entidad, la tarjeta de crédito con menor tasa efectiva anual máxima de financiación entre las que cumplen los filtros: segmento, tasas máximas de financiación y de adelanto en efectivo, comisiones de mantenimiento y renovación, y fecha en que la entidad la informó."
      meta={
        <>
          <CompareControl
            panel="tarjetas"
            filters={filters}
            data={data}
            selection={selection}
          />
          <PanelMeta
            builtOn={data.builtOn}
            lenders={data.lenders}
            products={data.products}
          />
        </>
      }
      loading={false}
      head={<CardHead />}
      body={
        data.rows.length ? (
          data.rows.map((row) => (
            <CardRow
              key={row.best.entityCode}
              row={row}
              selection={selection}
            />
          ))
        ) : (
          <EmptyBody columns={CARD_COLUMNS} />
        )
      }
      notes={
        <>
          <Pagination
            panel="tarjetas"
            filters={filters}
            page={data.page}
            pages={data.pages}
          />
          <p>
            Las tasas son efectivas anuales y máximas; las comisiones, de
            tarifario y sin bonificaciones.
          </p>
        </>
      }
    />
  );
};
