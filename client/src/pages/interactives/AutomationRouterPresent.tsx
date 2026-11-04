import { useCallback, useMemo, useState } from "react";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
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
  const { t, translate, sampleText } = useRouterTranslation();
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

  const isPopout = new URLSearchParams(search).get("popout") === "1";
  const exit = useCallback(() => {
    // A script-opened presentation closes without navigating the laptop.
    // If the browser refuses close (e.g. a manually opened URL), exit normally.
    if (isPopout) window.close();
    setLocation(ROUTER_PATH);
  }, [setLocation, isPopout]);

  const payload: RouterPayload | null = item
    ? (() => {
        const p = stripResult(item.payload) as RouterPayload;
        return { ...p, scores: { ...p.scores, ...(overrides[item.id] ?? {}) } };
      })()
    : null;
  const result = payload ? routeRequest(toRouterInput(payload), toIsoDate(new Date()), translate) : null;
  const edited = !!item && Object.keys(overrides[item.id] ?? {}).length > 0;

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        // Let native button activation handle both Enter and Space. Otherwise
        // the stage shortcut swallows Space before a grid cell can be selected.
        if ((e.target as HTMLElement | null)?.closest("button")) return false;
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
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label={t("interactives.ui.loading")} />
      </div>
    );
  }

  return (
    <PresentationFrame label={t("interactives.ui.presentation")} onExit={exit} onNext={() => go(1)} onPrev={() => go(-1)} onKey={onKey}>
      <Helmet>
        <title>{t("interactives.ui.presentation")} | Orion</title>
      </Helmet>
      {!item || !payload || !result ? (
        <div className="flex h-full flex-col items-center justify-center gap-8 px-24 text-center">
          <p className="text-[56px] font-bold">{t("interactives.ui.nothingPresent")}</p>
          <p className="text-[32px] text-[#d0d0e0]">
            {t("interactives.ui.presentHelp")}
          </p>
          <Link href={ROUTER_PATH} className="rounded-lg border-2 border-white px-8 py-4 text-[30px] font-semibold hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-300">
            {t("interactives.ui.openRouter")}
          </Link>
        </div>
      ) : (
        <div className="flex h-full flex-col px-14 pb-8 pt-10">
          <header className="mb-6">
            <p className="text-[26px] font-semibold uppercase tracking-[0.18em] text-[#b8b8d0]">
              {t("interactives.ui.name")} · <bdi>{current + 1} / {deck.length}</bdi>
              {edited && <span className="ms-4 normal-case tracking-normal text-yellow-300">{t("interactives.ui.live")}</span>}
            </p>
            <h1 className="mt-2 line-clamp-2 text-[54px] font-bold leading-[1.12]" data-testid="text-stage-title">
              {sampleText(item.title, "title", item.demoSet)}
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
                <p className="text-[28px] font-semibold uppercase tracking-wide text-[#b8b8d0]">{t("interactives.ui.gut")}</p>
                <p className="mt-1 text-[52px] font-bold leading-tight" data-testid="text-stage-gut">
                  {payload.gutAnswer ? routeLabel(payload.gutAnswer, t) : "—"}
                </p>
              </div>

              <div
                className={cn(
                  "rounded-2xl border-2 p-6",
                  revealed && result.route ? cn(ROUTE_STYLES[result.route].solid, "border-white") : "border-dashed border-[#6a6a88]",
                )}
                aria-live="polite"
              >
                <p className="text-[28px] font-semibold uppercase tracking-wide opacity-90">{t("interactives.ui.routedAnswer")}</p>
                {revealed ? (
                  <p className="mt-1 text-[56px] font-bold leading-tight" data-testid="text-stage-routed">
                    {result.route ? routeLabel(result.route, t) : t("interactives.ui.unrouted")}
                  </p>
                ) : (
                  <p className="mt-2 text-[34px] text-[#d0d0e0]">{t("interactives.ui.reveal")}</p>
                )}
              </div>

              {revealed && (
                <div className="space-y-4 text-[28px] leading-snug">
                  {result.stop && result.humanInTheLoopAlternative ? (
                    <p className="rounded-xl bg-red-700 p-5 font-semibold text-white">
                      {t("interactives.ui.instead", { alternative: result.humanInTheLoopAlternative })}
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
            {t("interactives.ui.shortcuts")}
          </footer>
        </div>
      )}
    </PresentationFrame>
  );
}
