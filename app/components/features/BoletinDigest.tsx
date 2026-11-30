import type { ReactNode } from "react";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import { Link } from "react-router";

import { ExternalLinkIcon } from "~/components/ui/ExternalLinkIcon";
import { Skeleton } from "~/components/ui/Skeleton";
import { UnavailableNotice } from "~/components/ui/UnavailableNotice";
import {
  RESUMEN_BOLETIN_LIMIT,
  boletinEditionHref,
  formatEditionDate,
  noticeHeadline,
  type BoletinDigest,
  type BoletinNotice,
  type BoletinResumen,
} from "~/lib/boletin";

const BOLETIN_PANEL_HREF = "/noticias?panel=boletin";

/** Reserves the populated grid's height in every state, so nothing below moves when the data arrives or fails. */
const panelGridClassName =
  "grid min-h-[calc(2*14rem+1*1rem)] gap-4 lg:grid-cols-2";
const resumenGridClassName = "grid min-h-40 gap-4 lg:grid-cols-3";

const linkClassName =
  "text-primary-text-100 underline-offset-4 focus-visible:outline-none hocus:underline";

interface BoletinHeadingProps {
  /** On Resumen the heading links to the full panel. */
  compact?: boolean;
}

const BoletinHeading = ({ compact = false }: BoletinHeadingProps) => (
  <div className="mb-5 flex items-center justify-between gap-4">
    <h2
      id="boletin-heading"
      className="shrink-0 border-b border-primary-500/30 pb-1 font-mono text-label-caps whitespace-nowrap text-text-200 uppercase"
    >
      Boletín Oficial
    </h2>
    {compact ? (
      <Link
        to={BOLETIN_PANEL_HREF}
        className="font-mono text-data-label text-text-200 transition-colors focus-visible:outline-none hocus:text-primary-text-100"
      >
        Ver todas
      </Link>
    ) : (
      <span className="font-mono text-data-label text-text-400">
        Primera sección
      </span>
    )}
  </div>
);

const editionLinkClassName =
  "flex size-9 items-center justify-center text-body-lg focus-visible:outline-none";

const EditionStep = ({
  date,
  direction,
}: {
  date: string | null;
  direction: "previous" | "next";
}) => {
  const Icon = direction === "previous" ? MdChevronLeft : MdChevronRight;
  const label =
    direction === "previous" ? "Edición anterior" : "Edición siguiente";

  if (date === null) {
    return (
      <span
        aria-hidden="true"
        className={`${editionLinkClassName} text-text-400 opacity-less`}
      >
        <Icon />
      </span>
    );
  }

  return (
    <Link
      to={boletinEditionHref(date)}
      aria-label={`${label}: ${formatEditionDate(date)}`}
      preventScrollReset
      className={`${editionLinkClassName} text-primary-text-100 hocus:bg-surface-900/80`}
    >
      <Icon aria-hidden="true" />
    </Link>
  );
};

interface EditionBarProps {
  /** Null while loading, when unavailable, and before the first edition: the bar keeps its height with both steps disabled. */
  digest: BoletinDigest | null;
  loading?: boolean;
}

/** Steps through the kept editions, older to the left; the middle names the edition on screen. */
const EditionBar = ({ digest, loading = false }: EditionBarProps) => {
  const editionDate = digest?.editionDate ?? null;
  const latest = digest !== null && digest.next === null;

  return (
    <nav
      aria-label="Ediciones del Boletín Oficial"
      className="mb-4 flex min-h-16 items-center justify-between gap-2 border border-base-700 bg-surface-950 px-2 py-2"
    >
      <EditionStep date={digest?.previous ?? null} direction="previous" />
      <div className="stack-1 min-w-0 text-center font-mono">
        {loading ? (
          <Skeleton className="h-4 w-48" />
        ) : editionDate ? (
          <>
            <p className="text-data-label text-text-100" aria-live="polite">
              {formatEditionDate(editionDate)}
            </p>
            {latest ? (
              <p className="text-label-caps text-text-400 uppercase">
                Última edición
              </p>
            ) : (
              <Link
                to={BOLETIN_PANEL_HREF}
                preventScrollReset
                className="block text-label-caps text-primary-text-100 uppercase underline-offset-4 focus-visible:outline-none hocus:underline"
              >
                Ir a la última edición
              </Link>
            )}
          </>
        ) : null}
      </div>
      <EditionStep date={digest?.next ?? null} direction="next" />
    </nav>
  );
};

/** The panel's intro says the summaries are automatic and the official text prevails, and Resumen's sources footer names them as automatic; a card only notes what sets it apart. Notices without a summary never get a card: the panel lists them under `UnsummarizedList`. */
const cardNote = (notice: BoletinNotice) =>
  notice.partial ? "Resumen de los primeros artículos" : null;

const NoticeCard = ({
  notice,
  compact = false,
}: {
  notice: BoletinNotice;
  compact?: boolean;
}) => (
  <article className="flex h-full flex-col border border-base-700 bg-surface-950 p-4">
    <p className="mb-3 font-mono text-data-label text-text-400">
      {notice.title ? `${notice.heading} · ${notice.norm}` : notice.rubro}
    </p>
    <h3 className="font-heading text-body-lg leading-tight text-text-100 md:leading-base">
      {noticeHeadline(notice)}
    </h3>
    {notice.summary ? (
      <p className="mt-2 text-body-sm text-text-300">{notice.summary}</p>
    ) : null}
    {!compact && notice.points.length > 0 ? (
      <ul className="mt-3 stack-2 list-disc pl-5 text-body-sm text-text-300">
        {notice.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    ) : null}
    <div className="mt-auto stack-2 pt-4 font-mono text-data-label">
      {cardNote(notice) ? (
        <p className="text-tertiary-text-400">{cardNote(notice)}</p>
      ) : null}
      <p className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-text-400">
        {notice.hasAnnexes ? <span>Incluye anexos</span> : null}
        <a
          href={notice.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Texto oficial: ${notice.heading}, ${notice.norm}. Abre en una nueva pestaña.`}
          className={linkClassName}
        >
          Texto oficial
          <ExternalLinkIcon />
        </a>
      </p>
    </div>
  </article>
);

const CardSkeleton = () => (
  <article
    className="h-56 border border-base-700 bg-surface-950 p-4"
    aria-hidden="true"
  >
    <Skeleton className="mb-4 h-4 w-2/5" />
    <Skeleton className="mb-2 h-5 w-4/5" />
    <Skeleton className="mb-2 h-4 w-full" />
    <Skeleton className="h-4 w-3/5" />
  </article>
);

const BoletinIntro = () => (
  <p className="mb-5 max-w-3xl text-body-sm text-text-300">
    Resúmenes automáticos de las normas de la primera sección que suelen afectar
    a los hogares: impuestos, tarifas, previsión social, comercio y regulación
    financiera. Se omiten las designaciones y los actos sobre personas. Ante
    cualquier diferencia, prevalece el texto publicado en el Boletín Oficial.
  </p>
);

const BoletinLoading = ({ compact = false }: { compact?: boolean }) => (
  <section aria-labelledby="boletin-heading">
    <BoletinHeading compact={compact} />
    {compact ? null : <BoletinIntro />}
    {compact ? null : <EditionBar digest={null} loading />}
    <div className={compact ? resumenGridClassName : panelGridClassName}>
      <span className="sr-only" role="status">
        Cargando resúmenes del Boletín Oficial
      </span>
      {Array.from(
        { length: compact ? RESUMEN_BOLETIN_LIMIT : 4 },
        (_, index) => (
          <CardSkeleton key={index} />
        ),
      )}
    </div>
  </section>
);

/** Every non-populated state of the grid, failed or empty, takes the shared amber notice inside the grid's reserved height. */
const Unavailable = ({
  className,
  children = "No fue posible consultar los resúmenes del Boletín Oficial en este momento.",
}: {
  className: string;
  children?: ReactNode;
}) => (
  <div className={className}>
    <div className="lg:col-span-full">
      <UnavailableNotice>{children}</UnavailableNotice>
    </div>
  </div>
);

const NO_EDITIONS_MESSAGE =
  "Todavía no hay ediciones procesadas. Los resúmenes se preparan cada mañana, después de la publicación del Boletín Oficial.";

const EMPTY_EDITION_MESSAGE =
  "Esta edición no incluye normas de los organismos seguidos.";

const NO_SUMMARIES_MESSAGE =
  "No fue posible preparar resúmenes de esta edición. Las normas seleccionadas figuran debajo, con el enlace a su texto oficial.";

/** Notices whose summary could not be prepared (the Boletín's site failed, or the answer did not pass the checks): one line each with the official reference, so the edition stays complete without cards that say nothing. */
const UnsummarizedList = ({ notices }: { notices: BoletinNotice[] }) => (
  <section aria-labelledby="boletin-unsummarized-heading" className="mt-8">
    <h3
      id="boletin-unsummarized-heading"
      className="mb-1 font-mono text-label-caps text-text-200 uppercase"
    >
      Otras normas de esta edición
    </h3>
    <p className="mb-3 text-body-sm text-text-400">
      Sin resumen disponible. Consulte el texto oficial.
    </p>
    <ul className="border-t border-base-700">
      {notices.map((notice) => (
        <li
          key={notice.id}
          className="flex flex-col gap-x-4 gap-y-1 border-b border-base-700 py-3 sm:flex-row sm:items-baseline sm:justify-between"
        >
          <p className="min-w-0 text-body-sm text-text-200">
            <span className="mr-2 font-mono text-data-label text-text-400">
              {notice.rubro}
            </span>
            {noticeHeadline(notice)}
          </p>
          <p className="flex shrink-0 gap-x-4 font-mono text-data-label text-text-400">
            {notice.hasAnnexes ? <span>Incluye anexos</span> : null}
            <a
              href={notice.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Texto oficial: ${notice.heading}, ${notice.norm}. Abre en una nueva pestaña.`}
              className={linkClassName}
            >
              Texto oficial
              <ExternalLinkIcon />
            </a>
          </p>
        </li>
      ))}
    </ul>
  </section>
);

const PendingNote = ({ pending }: { pending: number }) => (
  <p className="mt-4 font-mono text-data-label text-text-400" role="status">
    {pending === 1
      ? "Una norma más de esta edición está en preparación."
      : `${pending} normas más de esta edición están en preparación.`}
  </p>
);

/** The `/noticias?panel=boletin` listing: one kept edition, the latest by default; summaries as cards, then the notices without one as a compact list. */
const BoletinDigestPanel = ({ digest }: { digest: BoletinDigest | null }) => {
  const summarized =
    digest?.notices.filter((notice) => notice.status === "summarized") ?? [];

  const unsummarized =
    digest?.notices.filter((notice) => notice.status !== "summarized") ?? [];

  return (
    <section aria-labelledby="boletin-heading">
      <BoletinHeading />
      <BoletinIntro />
      {digest?.editionDate ? <EditionBar digest={digest} /> : null}
      {digest === null ? (
        <Unavailable className={panelGridClassName} />
      ) : digest.editionDate === null ? (
        <Unavailable className={panelGridClassName}>
          {NO_EDITIONS_MESSAGE}
        </Unavailable>
      ) : digest.notices.length === 0 ? (
        <Unavailable className={panelGridClassName}>
          {EMPTY_EDITION_MESSAGE}
        </Unavailable>
      ) : summarized.length === 0 ? (
        <Unavailable className={panelGridClassName}>
          {NO_SUMMARIES_MESSAGE}
        </Unavailable>
      ) : (
        <div className={panelGridClassName}>
          {summarized.map((notice) => (
            <NoticeCard key={notice.id} notice={notice} />
          ))}
        </div>
      )}
      {digest && digest.pending > 0 ? (
        <PendingNote pending={digest.pending} />
      ) : null}
      {unsummarized.length > 0 ? (
        <UnsummarizedList notices={unsummarized} />
      ) : null}
    </section>
  );
};

/** The Resumen card: up to three summaries, those affecting households first even from an earlier edition, then the latest edition's others. */
const BoletinResumenCard = ({
  resumen,
}: {
  resumen: BoletinResumen | null;
}) => (
  <section aria-labelledby="boletin-heading">
    <BoletinHeading compact />
    {resumen === null ? (
      <Unavailable className={resumenGridClassName} />
    ) : resumen.editionDate === null ? (
      <Unavailable className={resumenGridClassName}>
        Todavía no hay ediciones procesadas del Boletín Oficial.
      </Unavailable>
    ) : resumen.notices.length === 0 ? (
      <Unavailable className={resumenGridClassName}>
        {`La edición del ${formatEditionDate(resumen.editionDate)} no incluye resúmenes de normas. `}
        <Link to={BOLETIN_PANEL_HREF} className={linkClassName}>
          Ver la edición
        </Link>
      </Unavailable>
    ) : (
      <div className={resumenGridClassName}>
        {resumen.notices.map((notice) => (
          <NoticeCard key={notice.id} notice={notice} compact />
        ))}
      </div>
    )}
  </section>
);

export { BoletinDigestPanel, BoletinLoading, BoletinResumenCard };
