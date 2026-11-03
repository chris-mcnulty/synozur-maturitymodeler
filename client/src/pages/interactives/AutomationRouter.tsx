import { useEffect, useState } from "react";
import { Link, useSearch } from "wouter";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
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
import { cn } from "@/lib/utils";
import { RequestEditor } from "@/components/interactives/automation-router/RequestEditor";
import { BacklogView } from "@/components/interactives/automation-router/BacklogView";
import { RouteBadge } from "@/components/interactives/automation-router/RouteBadge";
import { LocalWorkBanner } from "@/components/interactives/LocalWorkBanner";
import { CORE_PRINCIPLE, IGNITE_DEMO_SET, RUNGS, RUNG_DEFS, type Route } from "@shared/interactives/automation-router/content";
import type { StoredRouterPayload } from "@shared/interactives/automation-router/payload";

const SLUG = "automation-router";
const PATH = "/interactives/automation-router";
type Item = InteractiveItemRecord<StoredRouterPayload>;

export default function AutomationRouter() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const store = useInteractiveItems<StoredRouterPayload>(SLUG);
  const search = useSearch();
  const [tab, setTab] = useState<"single" | "backlog">("single");
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(search).get("item"));
  const [demoBusy, setDemoBusy] = useState(false);

  const items = store.items as Item[];
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const demoCount = items.filter((i) => i.demoSet === IGNITE_DEMO_SET).length;
  const signedIn = store.mode === "account";

  // A selected item that disappears (deleted elsewhere) falls back to a new request.
  useEffect(() => {
    if (selectedId && !store.isLoading && !selected) setSelectedId(null);
  }, [selectedId, selected, store.isLoading]);

  const openItem = (id: string | null) => {
    setSelectedId(id);
    setTab("single");
    window.scrollTo({ top: 0 });
  };

  const loadDemo = async () => {
    setDemoBusy(true);
    try {
      const seeded = await store.loadDemoSet(IGNITE_DEMO_SET);
      toast({ title: "Ignite demo loaded", description: `${seeded.length} sample requests are ready, each with a gut answer.` });
      if (seeded[0]) openItem(seeded[0].id);
    } catch (err) {
      toast({ title: "Could not load the demo", description: apiErrorMessage(err), variant: "destructive" });
    } finally {
      setDemoBusy(false);
    }
  };

  const removeDemo = async () => {
    setDemoBusy(true);
    try {
      await store.removeDemoSet(IGNITE_DEMO_SET);
      toast({ title: "Demo set removed", description: "Only the sample requests were deleted." });
    } catch (err) {
      toast({ title: "Could not remove the demo", description: apiErrorMessage(err), variant: "destructive" });
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="container mx-auto max-w-screen-2xl space-y-6 px-4 py-6">
      <Helmet>
        <title>Automation Router | Orion Interactives</title>
        <meta
          name="description"
          content="Decide whether a Microsoft 365 Copilot automation request should be a prompt, a Cowork task, a skill, or an agent."
        />
      </Helmet>

      <div className="space-y-3">
        <Link href="/interactives" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-hub">
          <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
          {t("interactives.backToHub")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-1">
            <h1 className="text-3xl font-bold text-foreground">Automation Router: Prompt, Skill, Cowork Task, or Agent?</h1>
            <p className="text-muted-foreground">
              Score four signals for a Microsoft 365 Copilot automation request. The highest signal sets the route.{" "}
              <span className="font-medium text-foreground">{CORE_PRINCIPLE}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href={`${PATH}/present`} data-testid="link-present">
                <MonitorPlay className="mr-2 h-4 w-4" aria-hidden="true" />
                {t("interactives.present")}
              </Link>
            </Button>
            <Button variant="outline" onClick={loadDemo} disabled={demoBusy} data-testid="button-load-demo">
              {demoBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />}
              {demoCount > 0 ? "Reload Ignite demo" : t("interactives.router.loadDemo")}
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
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove the Ignite demo set?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This deletes the {demoCount} sample {demoCount === 1 ? "request" : "requests"}. Your own requests are not affected.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={removeDemo} data-testid="button-confirm-remove-demo">
                      Remove sample requests
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
        <ul className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2" aria-label="Rungs, lowest to highest">
          {RUNGS.map((r) => (
            <li key={r} className="flex items-start gap-2">
              <RouteBadge route={r} />
              <span className="text-muted-foreground">{RUNG_DEFS[r].description}</span>
            </li>
          ))}
        </ul>
      </div>

      <LocalWorkBanner store={store} returnPath={PATH} noun="request" />

      {store.error && (
        <Card>
          <CardContent className="p-4 text-sm text-destructive" role="alert">
            Your saved requests could not be loaded. {apiErrorMessage(store.error)}
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as "single" | "backlog")}>
        <TabsList>
          <TabsTrigger value="single" data-testid="tab-single">
            {t("interactives.router.tabSingle")}
          </TabsTrigger>
          <TabsTrigger value="backlog" data-testid="tab-backlog">
            {t("interactives.router.tabBacklog")} ({items.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="single" className="mt-4">
          <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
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
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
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
                          "w-full rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          i.id === selectedId ? "border-primary bg-primary/10" : "border-transparent",
                        )}
                        data-testid={`button-open-${i.id}`}
                      >
                        <span className="line-clamp-2 font-medium text-foreground">{i.title}</span>
                        <span className="mt-1 flex items-center gap-1.5">
                          <RouteBadge route={i.resultLabel as Route | null} />
                          {i.demoSet && <span className="text-xs text-muted-foreground">Sample</span>}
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
