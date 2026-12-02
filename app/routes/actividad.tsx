import { Suspense, useMemo } from "react";
import { Await, type ShouldRevalidateFunctionArgs } from "react-router";

import type { Route } from "./+types/actividad";
import {
  ActivityLoading,
  EconomicActivitySection,
} from "~/components/features/EconomicActivitySection";
import { IndicatorGroups } from "~/components/features/IndicatorCards";
import { LabourMarketSection } from "~/components/features/LabourMarketSection";
import { RouteError } from "~/components/layout/RouteError";
import { RouteFooter } from "~/components/ui/RouteFooter";
import { isUnavailablePreview } from "~/lib/data-preview";
import { getEconomicActivity } from "~/lib/economic-activity.server";
import { getLabourMarketData } from "~/lib/indec.server";
import { INDICATOR_DEFINITIONS, type IndicatorResult } from "~/lib/indicators";
import { getIndicators } from "~/lib/indicators.server";
import { LABOUR_VIEW_PARAM, LABOUR_YEARS_PARAM } from "~/lib/labour-market";
import { pageMeta } from "~/lib/meta";
import { useFailedDataRetry } from "~/lib/use-failed-data-retry";
import { workerEnvContext } from "~/lib/worker-context";

const INDICATOR_GROUPS_SHOWN = ["money"] as const;

export function meta() {
  return pageMeta({
    title: "Actividad",
    description:
      "Estimador mensual de actividad económica (EMAE), desocupación, subocupación, empleo, actividad e informalidad laboral, base monetaria y M2 privado, con períodos y fuentes.",
    path: "/actividad",
  });
}

export function loader({ request, context }: Route.LoaderArgs) {
  if (isUnavailablePreview(new URL(request.url).searchParams)) {
    return {
      activity: Promise.resolve(null),
      labour: Promise.resolve(null),
      indicators: Promise.resolve(
        INDICATOR_DEFINITIONS.map((definition): IndicatorResult => ({
          id: definition.id,
          point: null,
        })),
      ),
    };
  }

  const env = context.get(workerEnvContext);

  return {
    activity: getEconomicActivity(env).catch(() => null),
    labour: getLabourMarketData(env),
    indicators: getIndicators(env),
  };
}

/** The labour-market chart's options live in the URL but only recompute on the client. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (
    formMethod ||
    currentUrl.pathname !== nextUrl.pathname ||
    currentUrl.search === nextUrl.search
  )
    return defaultShouldRevalidate;

  const current = new URLSearchParams(currentUrl.searchParams);
  const next = new URLSearchParams(nextUrl.searchParams);

  for (const key of [LABOUR_VIEW_PARAM, LABOUR_YEARS_PARAM]) {
    current.delete(key);
    next.delete(key);
  }

  return current.toString() === next.toString()
    ? false
    : defaultShouldRevalidate;
}

/** Shared by the page, its hydration fallback and its error state, so the page keeps its title in all three. */
const ActividadHeader = () => (
  <header className="stack-2">
    <h1 className="font-heading text-headline-lg text-text-100">Actividad</h1>
    <p className="max-w-2xl text-body-lg text-text-200">
      La evolución de la actividad económica, del empleo y del dinero en
      circulación.
    </p>
  </header>
);

const ActividadFooter = () => (
  <RouteFooter>
    <p>
      Fuentes: INDEC vía Datos Argentina (EMAE); INDEC, Catálogo API-INDEC
      (EPH); BCRA.
    </p>
  </RouteFooter>
);

export default function Actividad({ loaderData }: Route.ComponentProps) {
  const retryNeeded = useMemo(
    () =>
      Promise.all([
        loaderData.activity,
        loaderData.labour,
        loaderData.indicators,
      ]).then(
        ([activity, labour, indicators]) =>
          activity === null ||
          labour === null ||
          indicators.some(
            (result) =>
              result.point === null &&
              INDICATOR_DEFINITIONS.some(
                (definition) =>
                  definition.id === result.id && definition.group === "money",
              ),
          ),
        () => true,
      ),
    [loaderData.activity, loaderData.labour, loaderData.indicators],
  );

  useFailedDataRetry(retryNeeded);

  return (
    <div className="stack-10">
      <ActividadHeader />

      <Suspense fallback={<ActivityLoading />}>
        <Await
          resolve={loaderData.activity}
          errorElement={<EconomicActivitySection activity={null} />}
        >
          {(activity) => <EconomicActivitySection activity={activity} />}
        </Await>
      </Suspense>

      <Suspense fallback={<LabourMarketSection />}>
        <Await
          resolve={loaderData.labour}
          errorElement={<LabourMarketSection data={null} />}
        >
          {(labour) => <LabourMarketSection data={labour} />}
        </Await>
      </Suspense>

      <Suspense fallback={<IndicatorGroups groups={INDICATOR_GROUPS_SHOWN} />}>
        <Await
          resolve={loaderData.indicators}
          errorElement={
            <IndicatorGroups groups={INDICATOR_GROUPS_SHOWN} results={[]} />
          }
        >
          {(results) => (
            <IndicatorGroups
              groups={INDICATOR_GROUPS_SHOWN}
              results={results}
            />
          )}
        </Await>
      </Suspense>

      <ActividadFooter />
    </div>
  );
}

export function HydrateFallback() {
  return (
    <div className="stack-10">
      <ActividadHeader />
      <ActivityLoading />
      <LabourMarketSection />
      <IndicatorGroups groups={INDICATOR_GROUPS_SHOWN} />
      <ActividadFooter />
    </div>
  );
}

export function ErrorBoundary() {
  return (
    <div className="stack-10">
      <ActividadHeader />
      <RouteError
        title="Actividad no disponible"
        detail="No fue posible mostrar esta sección en este momento. Actualice la página en unos minutos."
      />
    </div>
  );
}
