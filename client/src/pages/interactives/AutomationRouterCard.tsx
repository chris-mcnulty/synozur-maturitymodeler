import { Link, useParams } from "wouter";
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
  SIGNALS,
  GOVERNANCE_QUESTIONS,
  CORE_PRINCIPLE,
  RUNG_DEFS,
  routeLabel,
} from "@shared/interactives/automation-router/content";
import type { StoredRouterPayload } from "@shared/interactives/automation-router/payload";

const ROUTER_PATH = "/interactives/automation-router";

function yesNo(v: boolean | null) {
  return v === true ? "Yes" : v === false ? "No" : "Not answered";
}

/** Printable one-page routing card for a single request. */
export default function AutomationRouterCard() {
  const { id } = useParams<{ id: string }>();
  const store = useInteractiveItems<StoredRouterPayload>("automation-router");
  const item = (store.items as InteractiveItemRecord<StoredRouterPayload>[]).find((i) => i.id === id);

  if (store.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-10 text-center">
        <h1 className="text-2xl font-bold">Routing card not found</h1>
        <p className="text-muted-foreground">
          This request may have been deleted, or it was saved in a different browser or account.
        </p>
        <Button asChild>
          <Link href={ROUTER_PATH}>Back to the Automation Router</Link>
        </Button>
      </div>
    );
  }

  const p = item.payload;
  const r = p.result;
  const route = r?.route ?? null;

  return (
    <div className="routing-card-page min-h-screen bg-muted/40 py-8 print:bg-white print:py-0">
      <Helmet>
        <title>{`Routing card: ${item.title} | Orion`}</title>
      </Helmet>
      <style>{`@media print { @page { size: letter portrait; margin: 0.5in; } .routing-card-page { color: #000 !important; } }`}</style>

      <div className="mx-auto mb-4 flex max-w-[8.5in] items-center justify-between gap-2 px-4 print:hidden">
        <Button variant="ghost" asChild>
          <Link href={ROUTER_PATH} data-testid="link-back-router">
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Back
          </Link>
        </Button>
        <Button onClick={() => window.print()} data-testid="button-print-card">
          <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
          Print
        </Button>
      </div>

      <article
        className="mx-auto max-w-[8.5in] space-y-5 rounded-lg border bg-white p-10 text-[#111] shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        data-testid="routing-card"
      >
        <header className="border-b border-gray-300 pb-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-600">Automation Router · Routing card</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight">{item.title}</h1>
          {item.description && <p className="mt-1 text-sm text-gray-700">{item.description}</p>}
        </header>

        <section className={cn("rounded-md p-4 print:border print:border-black", route ? ROUTE_STYLES[route].solid : "bg-gray-100")}>
          <p className="text-xs font-semibold uppercase tracking-wide opacity-90">Route</p>
          <p className="text-2xl font-bold">{route ? routeLabel(route) : "Not routed yet"}</p>
          {route && route !== "do_not_automate" && <p className="text-sm opacity-95">{RUNG_DEFS[route].description}</p>}
        </section>

        {r && <p className="text-sm">{r.summary}</p>}

        {r?.humanInTheLoopAlternative && (
          <p className="rounded border border-red-700 p-3 text-sm">
            <span className="font-semibold">Human-in-the-loop alternative: </span>
            {r.humanInTheLoopAlternative}
          </p>
        )}
        {r?.ownerWarning && <p className="rounded border border-amber-700 p-3 text-sm font-semibold">{r.ownerWarning}</p>}
        {item.revisitDate && (
          <p className="text-sm">
            <span className="font-semibold">Revisit by {formatDate(item.revisitDate)}</span> — an unsure signal decided the
            route.
          </p>
        )}

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-700">Signals</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-300 text-left">
                <th className="py-1 pr-2 font-semibold">Signal</th>
                <th className="py-1 pr-2 font-semibold">Score</th>
                <th className="py-1 font-semibold">Why</th>
              </tr>
            </thead>
            <tbody>
              {SIGNAL_KEYS.map((k) => (
                <tr key={k} className="border-b border-gray-200 align-top">
                  <td className="py-1.5 pr-2 font-medium whitespace-nowrap">{SIGNALS[k].label}</td>
                  <td className="py-1.5 pr-2">
                    {p.scores[k] ?? "–"}
                    {p.unsure[k] ? " (unsure)" : ""}
                  </td>
                  <td className="py-1.5">{r?.signalRationales[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="grid gap-1 text-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">Governance</h2>
          <p>
            {GOVERNANCE_QUESTIONS.consequentialDecision} <span className="font-semibold">{yesNo(p.consequentialDecision)}</span>
          </p>
          <p>
            {GOVERNANCE_QUESTIONS.namedOwner} <span className="font-semibold">{yesNo(p.namedOwner)}</span>
          </p>
        </section>

        {r && (r.whatWouldChange.up || r.whatWouldChange.down) && (
          <section className="text-sm">
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-700">What would change this answer</h2>
            {r.whatWouldChange.up && <p>Up: {r.whatWouldChange.up}</p>}
            {r.whatWouldChange.down && <p>Down: {r.whatWouldChange.down}</p>}
          </section>
        )}

        {p.gutAnswer && (
          <section className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">Gut answer:</span> <RouteBadge route={p.gutAnswer} />
            <span className="font-semibold">Routed:</span> <RouteBadge route={route} />
          </section>
        )}

        <footer className="border-t border-gray-300 pt-3 text-xs text-gray-600">
          {CORE_PRINCIPLE} · Generated {formatDate(new Date().toISOString().slice(0, 10))} with Orion
        </footer>
      </article>
    </div>
  );
}
