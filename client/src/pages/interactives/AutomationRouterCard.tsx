import { Link, useParams } from "wouter";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RouteBadge } from "@/components/interactives/automation-router/RouteBadge";
import { formatDate } from "@/components/interactives/automation-router/RouteResultCard";
import { ROUTE_STYLES } from "@/components/interactives/automation-router/route-style";
import { useInteractiveItems, type InteractiveItemRecord } from "@/hooks/use-interactive-items";
import { cn } from "@/lib/utils";
import {
  SIGNAL_KEYS,
  routeLabel,
} from "@shared/interactives/automation-router/content";
import type { StoredRouterPayload } from "@shared/interactives/automation-router/payload";

const ROUTER_PATH = "/interactives/automation-router";

function yesNo(v: boolean | null, t: (key: string) => string) {
  return t(`interactives.ui.${v === true ? "yes" : v === false ? "no" : "notAnswered"}`);
}

/** Printable one-page routing card for a single request. */
export default function AutomationRouterCard() {
  const { t, resultFor, sampleText } = useRouterTranslation();
  const { id } = useParams<{ id: string }>();
  const store = useInteractiveItems<StoredRouterPayload>("automation-router");
  const item = (store.items as InteractiveItemRecord<StoredRouterPayload>[]).find((i) => i.id === id);

  if (store.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label={t("interactives.ui.loading")} />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-10 text-center">
        <h1 className="text-2xl font-bold">{t("interactives.ui.cardMissing")}</h1>
        <p className="text-muted-foreground">
          {t("interactives.ui.cardMissingHelp")}
        </p>
        <Button asChild>
          <Link href={ROUTER_PATH}>{t("interactives.ui.backRouter")}</Link>
        </Button>
      </div>
    );
  }

  const p = item.payload;
  const r = resultFor(p);
  const route = r?.route ?? null;

  return (
    <div className="routing-card-page min-h-screen bg-muted/40 py-8 print:bg-white print:py-0">
      <Helmet>
        <title>{t("interactives.ui.cardFor", { title: sampleText(item.title, "title", item.demoSet) })} | Orion</title>
      </Helmet>
      <style>{`@media print { @page { size: letter portrait; margin: 0.5in; } .routing-card-page { color: #000 !important; } }`}</style>

      <div className="mx-auto mb-4 flex max-w-[8.5in] items-center justify-between gap-2 px-4 print:hidden">
        <Button variant="ghost" asChild>
          <Link href={ROUTER_PATH} data-testid="link-back-router">
            <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t("interactives.ui.back")}
          </Link>
        </Button>
        <Button onClick={() => window.print()} data-testid="button-print-card">
          <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("interactives.ui.print")}
        </Button>
      </div>

      <article
        className="mx-auto max-w-[8.5in] space-y-5 rounded-lg border bg-white p-10 text-[#111] shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        data-testid="routing-card"
      >
        <header className="border-b border-gray-300 pb-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-600">{t("interactives.ui.name")} · {t("interactives.router.printCard")}</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight">{sampleText(item.title, "title", item.demoSet)}</h1>
          {item.description && <p className="mt-1 text-sm text-gray-700">{sampleText(item.description, "description", item.demoSet)}</p>}
        </header>

        <section className={cn("rounded-md p-4 print:border print:border-black", route ? ROUTE_STYLES[route].solid : "bg-gray-100")}>
          <p className="text-xs font-semibold uppercase tracking-wide opacity-90">{t("interactives.ui.route")}</p>
          <p className="text-2xl font-bold">{route ? routeLabel(route, t) : t("interactives.ui.unrouted")}</p>
          {route && route !== "do_not_automate" && <p className="text-sm opacity-95">{t(`interactives.content.rungs.${route}.description`)}</p>}
        </section>

        {r && <p className="text-sm">{r.summary}</p>}

        {r?.humanInTheLoopAlternative && (
          <p className="rounded border border-red-700 p-3 text-sm">
            <span className="font-semibold">{t("interactives.ui.alternative")}: </span>
            {r.humanInTheLoopAlternative}
          </p>
        )}
        {r?.ownerWarning && <p className="rounded border border-amber-700 p-3 text-sm font-semibold">{r.ownerWarning}</p>}
        {item.revisitDate && (
          <p className="text-sm">
            <span className="font-semibold">{t("interactives.ui.revisit", { date: formatDate(item.revisitDate) })}</span>{" "}
            {t("interactives.ui.revisitReason")}
          </p>
        )}

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-700">{t("interactives.ui.signals")}</h2>
          <table className="w-full table-fixed border-collapse text-sm [overflow-wrap:anywhere] print:table-auto print:[overflow-wrap:normal]">
            <colgroup>
              <col className="w-[28%] print:w-auto" />
              <col className="w-[14%] print:w-auto" />
              <col className="w-[58%] print:w-auto" />
            </colgroup>
            <thead>
              <tr className="border-b border-gray-300 text-start">
                <th className="py-1 pe-2 font-semibold">{t("interactives.ui.signal")}</th>
                <th className="py-1 pe-2 font-semibold">{t("interactives.ui.score")}</th>
                <th className="py-1 font-semibold">{t("interactives.ui.why")}</th>
              </tr>
            </thead>
            <tbody>
              {SIGNAL_KEYS.map((k) => (
                <tr key={k} className="border-b border-gray-200 align-top">
                  <td className="py-1.5 pe-2 font-medium">{t(`interactives.content.signals.${k}.label`)}</td>
                  <td className="py-1.5 pe-2">
                    {p.scores[k] ?? "–"}
                    {p.unsure[k] ? ` ${t("interactives.ui.unsureParen")}` : ""}
                  </td>
                  <td className="py-1.5">{r?.signalRationales[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="grid gap-1 text-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">{t("interactives.ui.governance")}</h2>
          <p>
            {t("interactives.content.governance.consequentialDecision")} <span className="font-semibold">{yesNo(p.consequentialDecision, t)}</span>
          </p>
          <p>
            {t("interactives.content.governance.namedOwner")} <span className="font-semibold">{yesNo(p.namedOwner, t)}</span>
          </p>
        </section>

        {r && (r.whatWouldChange.up || r.whatWouldChange.down) && (
          <section className="text-sm">
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-700">{t("interactives.ui.whatChanges")}</h2>
            {r.whatWouldChange.up && <p>{t("interactives.ui.up")}: {r.whatWouldChange.up}</p>}
            {r.whatWouldChange.down && <p>{t("interactives.ui.down")}: {r.whatWouldChange.down}</p>}
          </section>
        )}

        {p.gutAnswer && (
          <section className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{t("interactives.ui.gut")}:</span> <RouteBadge route={p.gutAnswer} />
            <span className="font-semibold">{t("interactives.ui.routed")}:</span> <RouteBadge route={route} />
          </section>
        )}

        <footer className="border-t border-gray-300 pt-3 text-xs text-gray-600">
          {t("interactives.content.principle")} · {t("interactives.ui.generated", { date: formatDate(new Date().toISOString().slice(0, 10)) })}
        </footer>
      </article>
    </div>
  );
}
