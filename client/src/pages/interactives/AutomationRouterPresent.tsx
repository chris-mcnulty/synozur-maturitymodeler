import { useCallback, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Helmet } from "react-helmet-async";
import { Loader2 } from "lucide-react";
import { PresentationFrame } from "@/components/interactives/PresentationFrame";
import { RoutingGrid } from "@/components/interactives/automation-router/RoutingGrid";
import { ROUTE_STYLES } from "@/components/interactives/automation-router/route-style";
import { useInteractiveItems, type InteractiveItemRecord } from "@/hooks/use-interactive-items";
import { cn } from "@/lib/utils";
import { IGNITE_DEMO_SET, routeLabel, type Score, type SignalKey } from "@shared/interactives/automation-router/content";
import { routeRequest, toIsoDate } from "@shared/interactives/automation-router/routing";
import { stripResult, toRouterInput, type RouterPayload, type StoredRouterPayload } from "@shared/interactives/automation-router/payload";

const ROUTER_PATH = "/interactives/automation-router";

type Item = InteractiveItemRecord<StoredRouterPayload>;

export default function AutomationRouterPresent() {
  const store = useInteractiveItems<StoredRouterPayload>("automation-router");
  const [, setLocation] = useLocation();
  const search = useSearch();
  const startId = new URLSearchParams(search).get("item");

  // Stepping order: from a chosen item through all items; otherwise the demo set if loaded.
  const deck: Item[] = useMemo(() => {
    const all = store.items as Item[];
    if (startId) return all;
    const demo = all.filter((i) => i.demoSet === IGNITE_DEMO_SET);
    return demo.length > 0 ? demo : all;
  }, [store.items, startId]);

  const [index, setIndex] = useState<number | null>(null);
  const current = index ?? Math.max(0, startId ? deck.findIndex((i) => i.id === startId) : 0);
  const item = deck[current];

  const [revealed, setRevealed] = useState(false);
  // Live "what if" edits on stage are never saved.
  const [overrides, setOverrides] = useState<Record<string, Partial<Record<SignalKey, Score>>>>({});

  const go = useCallback(
    (delta: number) => {
      if (deck.length === 0) return;
      setIndex((i) => {
        const base = i ?? current;
        return Math.min(deck.length - 1, Math.max(0, base + delta));
      });
      setRevealed(false);
    },
    [deck.length, current],
  );

  const exit = useCallback(() => setLocation(ROUTER_PATH), [setLocation]);

  const payload: RouterPayload | null = item
    ? (() => {
        const p = stripResult(item.payload) as RouterPayload;
        return { ...p, scores: { ...p.scores, ...(overrides[item.id] ?? {}) } };
      })()
    : null;
  const result = payload ? routeRequest(toRouterInput(payload), toIsoDate(new Date())) : null;
  const edited = !!item && Object.keys(overrides[item.id] ?? {}).length > 0;

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        if ((e.target as HTMLElement | null)?.tagName === "BUTTON" && e.key === "Enter") return false;
        setRevealed((r) => !r);
        return true;
      }
      if ((e.key === "r" || e.key === "R") && item) {
        setOverrides((o) => {
          const { [item.id]: _dropped, ...rest } = o;
          return rest;
        });
        return true;
      }
      return false;
    },
    [item],
  );

  if (store.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    );
  }

  return (
    <PresentationFrame label="Automation Router presentation" onExit={exit} onNext={() => go(1)} onPrev={() => go(-1)} onKey={onKey}>
      <Helmet>
        <title>Automation Router · Presentation | Orion</title>
      </Helmet>
      {!item || !payload || !result ? (
        <div className="flex h-full flex-col items-center justify-center gap-8 px-24 text-center">
          <p className="text-[56px] font-bold">Nothing to present yet</p>
          <p className="text-[32px] text-[#d0d0e0]">
            Add requests in the Automation Router or load the Ignite demo, then come back here.
          </p>
          <Link href={ROUTER_PATH} className="rounded-lg border-2 border-white px-8 py-4 text-[30px] font-semibold hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-300">
            Open the Automation Router
          </Link>
        </div>
      ) : (
        <div className="flex h-full flex-col px-14 pb-8 pt-10">
          <header className="mb-6">
            <p className="text-[26px] font-semibold uppercase tracking-[0.18em] text-[#b8b8d0]">
              Automation Router · {current + 1} / {deck.length}
              {edited && <span className="ml-4 normal-case tracking-normal text-yellow-300">Live what-if (not saved)</span>}
            </p>
            <h1 className="mt-2 line-clamp-2 text-[54px] font-bold leading-[1.12]" data-testid="text-stage-title">
              {item.title}
            </h1>
          </header>

          <div className="grid min-h-0 flex-1 grid-cols-[1080px_1fr] gap-12">
            <RoutingGrid
              variant="stage"
              scores={payload.scores as Record<SignalKey, Score | null>}
              decidingSignals={result.decidingSignals}
              unsure={payload.unsure}
              stop={result.stop}
              onSelect={(signal, score) =>
                setOverrides((o) => ({ ...o, [item.id]: { ...(o[item.id] ?? {}), [signal]: score } }))
              }
            />

            <div className="flex flex-col gap-6">
              <div className="rounded-2xl border-2 border-[#4a4a66] p-6">
                <p className="text-[28px] font-semibold uppercase tracking-wide text-[#b8b8d0]">Gut answer</p>
                <p className="mt-1 text-[52px] font-bold leading-tight" data-testid="text-stage-gut">
                  {payload.gutAnswer ? routeLabel(payload.gutAnswer) : "—"}
                </p>
              </div>

              <div
                className={cn(
                  "rounded-2xl border-2 p-6",
                  revealed && result.route ? cn(ROUTE_STYLES[result.route].solid, "border-white") : "border-dashed border-[#6a6a88]",
                )}
                aria-live="polite"
              >
                <p className="text-[28px] font-semibold uppercase tracking-wide opacity-90">Routed answer</p>
                {revealed ? (
                  <p className="mt-1 text-[56px] font-bold leading-tight" data-testid="text-stage-routed">
                    {result.route ? routeLabel(result.route) : "Not routed yet"}
                  </p>
                ) : (
                  <p className="mt-2 text-[34px] text-[#d0d0e0]">Press Space to reveal</p>
                )}
              </div>

              {revealed && (
                <div className="space-y-4 text-[28px] leading-snug">
                  {result.stop && result.humanInTheLoopAlternative ? (
                    <p className="rounded-xl bg-red-700 p-5 font-semibold text-white">
                      Instead: {result.humanInTheLoopAlternative}
                    </p>
                  ) : (
                    <p className="text-[#e6e6f0]">{result.summary}</p>
                  )}
                  {result.ownerWarning && (
                    <p className="rounded-xl bg-amber-300 p-5 font-semibold text-black">{result.ownerWarning}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          <footer className="mt-4 text-[22px] text-[#b8b8d0]">
            ← → change request · Space reveal · click a cell to try a different score · R reset · Esc exit
          </footer>
        </div>
      )}
    </PresentationFrame>
  );
}
