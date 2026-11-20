import { useEffect, useMemo, useRef, useState } from "react";
import { trackActivity } from "@/lib/first-party-analytics";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
import { Loader2, Printer, Save, Sparkles, Trash2, MonitorPlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
import { apiRequest } from "@/lib/queryClient";
import { apiErrorMessage } from "@/lib/interactives/errors";
import { openPresentationPopout, presentationWindowUrl } from "@/lib/interactives/presentation-window";
import type { InteractiveItemRecord, InteractiveItemsStore } from "@/hooks/use-interactive-items";
import {
  SIGNAL_KEYS,
  ROUTES,
  routeLabel,
  type Route,
  type Score,
  type SignalKey,
} from "@shared/interactives/automation-router/content";
import { routeRequest, toIsoDate } from "@shared/interactives/automation-router/routing";
import {
  emptyRouterPayload,
  stripResult,
  toRouterInput,
  type RouterPayload,
  type StoredRouterPayload,
} from "@shared/interactives/automation-router/payload";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@shared/interactives/csv";
import { SignalPicker, type ScoreSuggestion } from "./SignalPicker";
import { GovernanceChecks, type BooleanSuggestion } from "./GovernanceChecks";
import { RouteResultCard } from "./RouteResultCard";
import { RoutingGrid } from "./RoutingGrid";
import { BuildStarter } from "./BuildStarter";

interface SuggestionResponse {
  scores: Record<SignalKey, ScoreSuggestion>;
  consequentialDecision: BooleanSuggestion;
  namedOwner: BooleanSuggestion;
}

type PendingSuggestions = {
  scores: Partial<Record<SignalKey, ScoreSuggestion>>;
  consequentialDecision?: BooleanSuggestion | null;
  namedOwner?: BooleanSuggestion | null;
};

interface Draft {
  title: string;
  description: string;
  payload: RouterPayload;
}

function draftFrom(item: InteractiveItemRecord<StoredRouterPayload> | null): Draft {
  if (!item) return { title: "", description: "", payload: emptyRouterPayload() };
  return {
    title: item.title,
    description: item.description,
    payload: stripResult(item.payload) as RouterPayload,
  };
}

export function RequestEditor({
  store,
  item,
  signedIn,
  onSelect,
}: {
  store: InteractiveItemsStore<StoredRouterPayload>;
  item: InteractiveItemRecord<StoredRouterPayload> | null;
  signedIn: boolean;
  onSelect: (id: string | null) => void;
}) {
  const { t, i18n, translate, sampleText } = useRouterTranslation();
  const { toast } = useToast();
  // The parent remounts this editor (key) when a different item is selected.
  const [baseline, setBaseline] = useState<Draft>(() => draftFrom(item));
  const [draft, setDraft] = useState<Draft>(baseline);
  const [pending, setPending] = useState<PendingSuggestions>({ scores: {} });
  const [saving, setSaving] = useState(false);
  const activityStarted = useRef(false);
  const activityScored = useRef(false);
  const activityCompleted = useRef(false);

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const result = useMemo(() => routeRequest(toRouterInput(draft.payload), toIsoDate(new Date()), translate), [draft.payload, t, i18n.resolvedLanguage]);
  // Saved items keep their original revisit date while the step-down still applies.
  const displayResult =
    result.revisitDate && item?.payload.result?.revisitDate ? { ...result, revisitDate: item.payload.result.revisitDate } : result;
  const pendingCount =
    Object.keys(pending.scores).length + (pending.consequentialDecision ? 1 : 0) + (pending.namedOwner ? 1 : 0);
  useEffect(() => {
    if (item?.demoSet || !activityStarted.current || activityCompleted.current || result.status !== "complete") return;
    activityCompleted.current = true;
    trackActivity("interactive_completed", "automation-router");
  }, [result.status, draft.payload, item?.demoSet]);

  const { data: aiStatus } = useQuery<{ available: boolean }>({
    queryKey: ["/api/interactives/automation-router/ai-status"],
  });

  const suggest = useMutation({
    mutationFn: async (): Promise<SuggestionResponse> =>
      apiRequest("/api/interactives/automation-router/suggest", "POST", {
        title: draft.title,
        description: draft.description,
        locale: i18n.resolvedLanguage?.split("-")[0] ?? "en",
      }),
    onSuccess: (data) => {
      setPending({
        scores: { ...data.scores },
        consequentialDecision: data.consequentialDecision,
        namedOwner: data.namedOwner,
      });
      toast({
        title: t("interactives.ui.aiReady"),
        description: t("interactives.ui.aiReview"),
      });
    },
    onError: (err) => toast({ title: t("interactives.ui.noSuggestions"), description: apiErrorMessage(err), variant: "destructive" }),
  });

  const setPayload = (fn: (p: RouterPayload) => RouterPayload) => {
    if (!item?.demoSet && !activityStarted.current) {
      activityStarted.current = true;
      trackActivity("interactive_started", "automation-router");
    }
    setDraft((d) => ({ ...d, payload: fn(d.payload) }));
  };

  const setScore = (key: SignalKey, score: Score) => {
    if (!item?.demoSet && !activityScored.current) {
      activityScored.current = true;
      trackActivity("router_score_changed", "automation-router");
    }
    setPayload((p) => ({ ...p, scores: { ...p.scores, [key]: score } }));
    setPending((s) => {
      const { [key]: _dropped, ...rest } = s.scores;
      return { ...s, scores: rest };
    });
  };

  const setGovernance = (key: "consequentialDecision" | "namedOwner", value: boolean | null) => {
    setPayload((p) => ({ ...p, [key]: value }));
    setPending((s) => ({ ...s, [key]: null }));
  };

  const handleSave = async () => {
    const title = draft.title.trim();
    if (!title) {
      toast({ title: t("interactives.ui.addTitle"), description: t("interactives.ui.titleRequired"), variant: "destructive" });
      document.getElementById("request-title")?.focus();
      return;
    }
    setSaving(true);
    try {
      if (item) {
        await store.update(item.id, { title, description: draft.description, payload: draft.payload });
        if (!signedIn && !item.demoSet) trackActivity("router_local_saved", "automation-router");
        const saved = { ...draft, title };
        setDraft(saved);
        setBaseline(saved);
        toast({ title: t("interactives.router.saved") });
      } else {
        const created = await store.create({ title, description: draft.description, payload: draft.payload });
        if (!signedIn) trackActivity("router_local_saved", "automation-router");
        toast({
          title: t("interactives.router.saved"),
          description: signedIn ? undefined : t("interactives.ui.localSaved"),
        });
        onSelect(created.id);
      }
    } catch (err) {
      toast({ title: t("interactives.ui.saveFailed"), description: apiErrorMessage(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const prepareStarter = async (): Promise<string | null> => {
    const title = draft.title.trim();
    if (!title) {
      toast({ title: t("interactives.ui.addTitle"), description: t("interactives.ui.titleRequired"), variant: "destructive" });
      document.getElementById("request-title")?.focus();
      return null;
    }
    try {
      let savedId: string;
      if (item) {
        const saved = await store.update(item.id, { title, description: draft.description, payload: draft.payload });
        savedId = saved.id;
        setDraft({ ...draft, title });
        setBaseline({ ...draft, title });
      } else {
        const created = await store.create({ title, description: draft.description, payload: draft.payload });
        savedId = created.id;
        setDraft({ ...draft, title });
        setBaseline({ ...draft, title });
        onSelect(created.id);
      }
      if (!signedIn) {
        sessionStorage.setItem("orion:automation-router:pending-starter", JSON.stringify({
          title, description: draft.description, payload: draft.payload, localId: savedId,
        }));
        window.location.href = `/auth?redirect=${encodeURIComponent("/interactives/automation-router?routerReturn=1")}`;
        return null;
      }
      return savedId;
    } catch (err) {
      toast({ title: t("interactives.ui.saveFailed"), description: apiErrorMessage(err), variant: "destructive" });
      return null;
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    try {
      await store.remove(item.id);
      onSelect(null);
      toast({ title: t("interactives.ui.deleted") });
    } catch (err) {
      toast({ title: t("interactives.ui.deleteFailed"), description: apiErrorMessage(err), variant: "destructive" });
    }
  };

  const aiDisabledReason = !signedIn
    ? t("interactives.router.suggestSignIn")
    : aiStatus && !aiStatus.available
      ? t("interactives.ui.aiUnavailable")
      : !draft.title.trim()
        ? t("interactives.ui.aiNeedsTitle")
        : null;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-6">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="space-y-1.5">
              <Label htmlFor="request-title">{t("interactives.ui.requestTitle")}</Label>
              <Input
                id="request-title"
                value={sampleText(draft.title, "title", item?.demoSet)}
                maxLength={MAX_TITLE_LENGTH}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                data-testid="input-request-title"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="request-description">{t("interactives.ui.descriptionOptional")}</Label>
              <Textarea
                id="request-description"
                value={sampleText(draft.description, "description", item?.demoSet)}
                maxLength={MAX_DESCRIPTION_LENGTH}
                rows={3}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                data-testid="input-request-description"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Tooltip>
                <TooltipTrigger asChild>
                  {/* Wrapper keeps the tooltip reachable when the button is disabled. */}
                  <span tabIndex={aiDisabledReason ? 0 : -1} className="inline-flex">
                    <Button
                      variant="outline"
                      onClick={() => suggest.mutate()}
                      disabled={!!aiDisabledReason || suggest.isPending}
                      data-testid="button-suggest-scores"
                    >
                      {suggest.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
                      )}
                      {t("interactives.router.suggest")}
                    </Button>
                  </span>
                </TooltipTrigger>
                {aiDisabledReason && <TooltipContent>{aiDisabledReason}</TooltipContent>}
              </Tooltip>
              {aiDisabledReason && (
                <span className="text-sm text-muted-foreground" data-testid="text-ai-disabled">
                  {!signedIn ? (
                    <Link href={`/auth?redirect=${encodeURIComponent("/interactives/automation-router")}`} className="underline">
                      {aiDisabledReason}
                    </Link>
                  ) : (
                    aiDisabledReason
                  )}
                </span>
              )}
              {pendingCount > 0 && (
                <span className="text-sm font-medium text-primary" role="status" data-testid="text-pending-suggestions">
                  {t("interactives.ui.pending", { count: pendingCount })}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-8 p-5">
            {SIGNAL_KEYS.map((key) => (
              <SignalPicker
                key={key}
                signal={key}
                score={draft.payload.scores[key] as Score | null}
                unsure={draft.payload.unsure[key]}
                deciding={result.decidingSignals.includes(key)}
                suggestion={pending.scores[key] ?? null}
                onScore={(s) => setScore(key, s)}
                onUnsure={(u) => setPayload((p) => ({ ...p, unsure: { ...p.unsure, [key]: u } }))}
                onAcceptSuggestion={() => {
                  const s = pending.scores[key];
                  if (s) setScore(key, s.score);
                }}
                onDismissSuggestion={() =>
                  setPending((s) => {
                    const { [key]: _dropped, ...rest } = s.scores;
                    return { ...s, scores: rest };
                  })
                }
              />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-6 p-5">
            <GovernanceChecks
              consequentialDecision={draft.payload.consequentialDecision}
              namedOwner={draft.payload.namedOwner}
              suggestions={{ consequentialDecision: pending.consequentialDecision, namedOwner: pending.namedOwner }}
              onChange={setGovernance}
              onAcceptSuggestion={(key) => {
                const s = pending[key];
                if (s && s.value !== null) setGovernance(key, s.value);
              }}
              onDismissSuggestion={(key) => setPending((s) => ({ ...s, [key]: null }))}
            />
            <div className="space-y-1.5 max-w-sm">
              <Label htmlFor="gut-answer">{t("interactives.ui.gutOptional")}</Label>
              <Select
                dir={i18n.dir()}
                value={draft.payload.gutAnswer ?? "none"}
                onValueChange={(v) => setPayload((p) => ({ ...p, gutAnswer: v === "none" ? null : (v as Route) }))}
              >
                <SelectTrigger id="gut-answer" data-testid="select-gut-answer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("interactives.ui.noGut")}</SelectItem>
                  {ROUTES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {routeLabel(r, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t("interactives.ui.compareGut")}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={handleSave} disabled={saving || (!!item && !dirty)} data-testid="button-save-request">
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="mr-2 h-4 w-4" aria-hidden="true" />}
            {item ? t("interactives.router.saveChanges") : t("interactives.router.save")}
          </Button>
          {item && (
            <>
              <Button variant="outline" asChild>
                <Link href={`/interactives/automation-router/card/${item.id}`} data-testid="link-routing-card">
                  <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t("interactives.router.printCard")}
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <a href={presentationWindowUrl(item.id)} target="_blank" rel="noopener noreferrer" onClick={openPresentationPopout} title={t("interactives.popoutHint")} data-testid="link-present-item">
                  <MonitorPlay className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t("interactives.presentPopout")}
                </a>
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" aria-label={t("interactives.ui.deleteRequest")} data-testid="button-delete-request">
                    <Trash2 className="me-2 h-4 w-4" aria-hidden="true" />
                    {t("interactives.ui.deleteRequest")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader className="text-start sm:text-start">
                    <AlertDialogTitle>{t("interactives.ui.deleteTitle")}</AlertDialogTitle>
                    <AlertDialogDescription>{t("interactives.ui.deleteDetail", { title: sampleText(item.title, "title", item.demoSet) })}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("interactives.ui.cancel")}</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete} data-testid="button-confirm-delete">
                      {t("interactives.router.delete")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
          {item && (
            <span className="text-sm text-muted-foreground" role="status" data-testid="text-save-state">
              {dirty ? t("interactives.router.unsaved") : t("interactives.router.saved")}
            </span>
          )}
        </div>
        <RouteResultCard result={displayResult} gutAnswer={draft.payload.gutAnswer} />
        {displayResult.route && <BuildStarter itemId={item?.id ?? null} route={displayResult.route} dirty={dirty} ownerConfirmed={draft.payload.namedOwner === true} signedIn={signedIn} onPrepare={prepareStarter} />}
        <Card>
          <CardContent className="p-4">
            <h3 className="mb-2 text-sm font-semibold text-foreground">{t("interactives.ui.grid")}</h3>
            <RoutingGrid
              scores={draft.payload.scores as Record<SignalKey, Score | null>}
              decidingSignals={result.decidingSignals}
              unsure={draft.payload.unsure}
              stop={result.stop}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
