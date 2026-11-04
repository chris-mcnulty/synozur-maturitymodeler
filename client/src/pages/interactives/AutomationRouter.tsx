import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { Helmet } from "react-helmet-async";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
import { ArrowLeft, Loader2, MonitorPlay, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useInteractiveItems, type InteractiveItemRecord } from "@/hooks/use-interactive-items";
import { apiErrorMessage } from "@/lib/interactives/errors";
import { openPresentationPopout, presentationWindowUrl } from "@/lib/interactives/presentation-window";
import { cn } from "@/lib/utils";
import { RequestEditor } from "@/components/interactives/automation-router/RequestEditor";
import { BacklogView } from "@/components/interactives/automation-router/BacklogView";
import { RouteBadge } from "@/components/interactives/automation-router/RouteBadge";
import { LocalWorkBanner } from "@/components/interactives/LocalWorkBanner";
import { IGNITE_DEMO_SET, RUNGS, type Route } from "@shared/interactives/automation-router/content";
import type { StoredRouterPayload } from "@shared/interactives/automation-router/payload";

const SLUG = "automation-router";
const PATH = "/interactives/automation-router";
type Item = InteractiveItemRecord<StoredRouterPayload>;

export default function AutomationRouter() {
  const { t, i18n, sampleText } = useRouterTranslation();
  const { toast } = useToast();
  const store = useInteractiveItems<StoredRouterPayload>(SLUG);
  const search = useSearch();
  const [tab, setTab] = useState<"single" | "backlog">("single");
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(search).get("item"));
  const [demoBusy, setDemoBusy] = useState(false);
  const returningStarter = useRef(false);
  const demoLinkHandled = useRef(false);

  const items = store.items as Item[];
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const demoCount = items.filter((i) => i.demoSet === IGNITE_DEMO_SET).length;
  const signedIn = store.mode === "account";

  useEffect(() => {
    if (!signedIn || returningStarter.current) return;
    if (new URLSearchParams(search).get("routerReturn") !== "1") return;
    const raw = sessionStorage.getItem("orion:automation-router:pending-starter");
    if (!raw) return;
    const claimKey = "orion:automation-router:pending-starter:claim";
    const claimTime = Number(sessionStorage.getItem(claimKey) ?? 0);
    if (claimTime && Date.now() - claimTime < 60_000) return;
    if (claimTime) sessionStorage.removeItem(claimKey);
    let pending: { title: string; description: string; payload: StoredRouterPayload; localId?: string };
    try { pending = JSON.parse(raw); } catch { sessionStorage.removeItem("orion:automation-router:pending-starter"); return; }
    returningStarter.current = true;
    sessionStorage.setItem(claimKey, String(Date.now()));
    void store.create({ title: pending.title, description: pending.description, payload: pending.payload })
      .then(async (created) => {
        sessionStorage.removeItem("orion:automation-router:pending-starter");
        sessionStorage.removeItem("orion:automation-router:pending-starter:claim");
        if (pending.localId) store.removeLocalItem(pending.localId);
        openItem(created.id);
        toast({ title: "Request saved to your account", description: "Your build starter is ready to generate when you choose." });
      })
      .catch((err) => {
        returningStarter.current = false;
        sessionStorage.removeItem("orion:automation-router:pending-starter:claim");
        toast({ title: t("interactives.ui.saveFailed"), description: apiErrorMessage(err), variant: "destructive" });
      });
  }, [signedIn, store.create, store.removeLocalItem, toast, t, search]);

  // A selected item that disappears (deleted elsewhere) falls back to a new request.
  useEffect(() => {
    if (selectedId && !store.isLoading && !selected) setSelectedId(null);
  }, [selectedId, selected, store.isLoading]);

  const openItem = (id: string | null) => {
    setSelectedId(id);
    setTab("single");
    // Keep the saved request addressable after refresh/browser closure.
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("item", id);
    else url.searchParams.delete("item");
    window.history.replaceState(window.history.state, "", url);
    window.scrollTo({ top: 0 });
  };

  const loadDemo = async () => {
    setDemoBusy(true);
    try {
      const seeded = await store.loadDemoSet(IGNITE_DEMO_SET);
      toast({ title: t("interactives.ui.demoLoaded"), description: t("interactives.ui.demoReady", { count: seeded.length }) });
      if (seeded[0] && !selectedId) openItem(seeded[0].id);
    } catch (err) {
      toast({ title: t("interactives.ui.demoLoadFailed"), description: apiErrorMessage(err), variant: "destructive" });
    } finally {
      setDemoBusy(false);
    }
  };

  const loadDemoRef = useRef(loadDemo);
  loadDemoRef.current = loadDemo;
  useEffect(() => {
    if (demoLinkHandled.current || new URLSearchParams(search).get("demo") !== "1" || store.isLoading) return;
    demoLinkHandled.current = true;
    const existingDemo = items.find((item) => item.demoSet === IGNITE_DEMO_SET);
    if (existingDemo) {
      if (!selectedId) openItem(existingDemo.id);
      return;
    }
    void loadDemoRef.current();
  }, [search, store.isLoading, demoCount, selectedId]);

  const removeDemo = async () => {
    setDemoBusy(true);
    try {
      await store.removeDemoSet(IGNITE_DEMO_SET);
      toast({ title: t("interactives.ui.demoRemoved"), description: t("interactives.ui.demoRemovedDetail") });
    } catch (err) {
      toast({ title: t("interactives.ui.demoRemoveFailed"), description: apiErrorMessage(err), variant: "destructive" });
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="container mx-auto max-w-screen-2xl space-y-6 px-4 py-6">
      <Helmet>
        <title>{t("interactives.ui.name")} | Orion</title>
        <meta
          name="description"
          content={t("interactives.ui.description")}
        />
      </Helmet>

      <div className="space-y-3">
        <Link href="/interactives" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-hub">
          <ArrowLeft className="me-1 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {t("interactives.backToHub")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-1">
            <h1 className="text-3xl font-bold text-foreground">{t("interactives.ui.title")}</h1>
            <p className="text-muted-foreground">
              {t("interactives.ui.intro")}{" "}
              <span className="font-medium text-foreground">{t("interactives.content.principle")}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <a href={presentationWindowUrl()} target="_blank" rel="noopener noreferrer" onClick={openPresentationPopout} title={t("interactives.popoutHint")} data-testid="link-present">
                <MonitorPlay className="mr-2 h-4 w-4" aria-hidden="true" />
                {t("interactives.presentPopout")}
              </a>
            </Button>
            <Button variant="outline" onClick={loadDemo} disabled={demoBusy} data-testid="button-load-demo">
              {demoBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />}
              {demoCount > 0 ? t("interactives.ui.reloadDemo") : t("interactives.router.loadDemo")}
            </Button>
            {demoCount > 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" disabled={demoBusy} data-testid="button-remove-demo">
                    <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                    {t("interactives.router.removeDemo")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader className="text-start sm:text-start">
                    <AlertDialogTitle>{t("interactives.ui.removeDemoTitle")}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("interactives.ui.removeDemoDetail", { count: demoCount })}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("interactives.ui.cancel")}</AlertDialogCancel>
                    <AlertDialogAction onClick={removeDemo} data-testid="button-confirm-remove-demo">
                      {t("interactives.ui.removeSamples")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
        <ul className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2" aria-label={t("interactives.ui.rungOrder")}>
          {RUNGS.map((r) => (
            <li key={r} className="flex items-start gap-2">
              <RouteBadge route={r} />
              <span className="text-muted-foreground">{t(`interactives.content.rungs.${r}.description`)}</span>
            </li>
          ))}
        </ul>
      </div>

      <LocalWorkBanner store={store} returnPath={PATH} />

      {store.error && (
        <Card>
          <CardContent className="p-4 text-sm text-destructive" role="alert">
            {t("interactives.ui.loadFailed")} {apiErrorMessage(store.error)}
          </CardContent>
        </Card>
      )}

      <Tabs dir={i18n.dir()} value={tab} onValueChange={(v) => setTab(v as "single" | "backlog")}>
        <TabsList>
          <TabsTrigger value="single" data-testid="tab-single">
            {t("interactives.router.tabSingle")}
          </TabsTrigger>
          <TabsTrigger value="backlog" data-testid="tab-backlog">
            {t("interactives.router.tabBacklog")} ({items.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="single" className="mt-4">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside aria-labelledby="saved-requests-heading" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 id="saved-requests-heading" className="text-sm font-semibold text-foreground">
                  {t("interactives.router.savedRequests")}
                </h2>
                <Button size="sm" variant="ghost" onClick={() => openItem(null)} data-testid="button-new-request">
                  <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                  {t("interactives.router.newRequest")}
                </Button>
              </div>
              {store.isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label={t("interactives.ui.loading")} />
              ) : items.length === 0 ? (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground" data-testid="text-no-saved">
                  {t("interactives.router.noSavedRequests")}
                </p>
              ) : (
                <ul className="max-h-[70vh] space-y-1 overflow-y-auto pr-1">
                  {items.map((i) => (
                    <li key={i.id}>
                      <button
                        type="button"
                        onClick={() => openItem(i.id)}
                        aria-current={i.id === selectedId ? "true" : undefined}
                        className={cn(
                          "w-full rounded-md border px-3 py-2 text-start text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          i.id === selectedId ? "border-primary bg-primary/10" : "border-transparent",
                        )}
                        data-testid={`button-open-${i.id}`}
                      >
                        <span className="line-clamp-2 font-medium text-foreground">{sampleText(i.title, "title", i.demoSet)}</span>
                        <span className="mt-1 flex items-center gap-1.5">
                          <RouteBadge route={i.resultLabel as Route | null} />
                          {i.demoSet && <span className="text-xs text-muted-foreground">{t("interactives.ui.sample")}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
            <RequestEditor key={selected?.id ?? "new"} store={store} item={selected} signedIn={signedIn} onSelect={openItem} />
          </div>
        </TabsContent>

        <TabsContent value="backlog" className="mt-4">
          <BacklogView store={store} onOpen={(id) => openItem(id)} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
