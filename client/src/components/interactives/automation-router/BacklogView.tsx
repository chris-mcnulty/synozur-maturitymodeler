import { useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
import { AlertTriangle, CalendarClock, Download, ListPlus, OctagonX, Pencil, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { apiErrorMessage } from "@/lib/interactives/errors";
import { downloadCsv } from "@/lib/interactives/download";
import { trackActivity } from "@/lib/first-party-analytics";
import type { InteractiveItemRecord, InteractiveItemsStore } from "@/hooks/use-interactive-items";
import { parseLines, parseTitledCsv, type ImportIssue } from "@shared/interactives/csv";
import {
  SIGNAL_KEYS,
  ROUTES,
  routeLabel,
  type Route,
  type Score,
  type SignalKey,
} from "@shared/interactives/automation-router/content";
import { emptyRouterPayload, stripResult, type RouterPayload, type StoredRouterPayload } from "@shared/interactives/automation-router/payload";
import { RouteBadge } from "./RouteBadge";
import { ROUTE_STYLES } from "./route-style";
import { formatDate } from "./RouteResultCard";

type Item = InteractiveItemRecord<StoredRouterPayload>;
type Filter = Route | "all" | "unrouted";

const MAX_IMPORT_BYTES = 1024 * 1024;

export function BacklogView({
  store,
  onOpen,
}: {
  store: InteractiveItemsStore<StoredRouterPayload>;
  onOpen: (id: string) => void;
}) {
  const { t, i18n, translate, resultFor, sampleText } = useRouterTranslation();
  const { toast } = useToast();
  const [pasteText, setPasteText] = useState("");
  const [issues, setIssues] = useState<ImportIssue[]>([]);
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const [clearIds, setClearIds] = useState<string[] | null>(null);
  const [clearing, setClearing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const items = store.items as Item[];

  const counts = useMemo(() => {
    const c: Record<string, number> = { unrouted: 0 };
    for (const r of ROUTES) c[r] = 0;
    for (const i of items) c[i.resultLabel ?? "unrouted"] = (c[i.resultLabel ?? "unrouted"] ?? 0) + 1;
    return c;
  }, [items]);

  const visible = useMemo(
    () =>
      items.filter((i) =>
        filter === "all" ? true : filter === "unrouted" ? !i.resultLabel : i.resultLabel === filter,
      ),
    [items, filter],
  );

  const importRows = async (rows: { title: string; description: string }[], rowIssues: ImportIssue[], source: string) => {
    setIssues(rowIssues);
    if (rows.length === 0) {
      if (rowIssues.length === 0) toast({ title: t("interactives.ui.nothingImport"), description: t("interactives.ui.noImport") });
      return;
    }
    setImporting(true);
    try {
      await store.bulkCreate(rows.map((r) => ({ ...r, payload: emptyRouterPayload() })));
      toast({
        title: t("interactives.ui.added", { count: rows.length }),
        description:
          rowIssues.length > 0 ? t("interactives.ui.skipped", { count: rowIssues.length }) : t("interactives.ui.scoreEach"),
      });
      return true;
    } catch (err) {
      toast({ title: t("interactives.ui.importFailed"), description: apiErrorMessage(err), variant: "destructive" });
      return false;
    } finally {
      setImporting(false);
    }
  };

  const handlePaste = async () => {
    const { rows, issues: rowIssues } = parseLines(pasteText, translate);
    const ok = await importRows(rows, rowIssues, "pasted text");
    if (ok) setPasteText("");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setIssues([{ line: 0, message: t("interactives.ui.fileTooLarge") }]);
      return;
    }
    const text = await file.text();
    const { rows, issues: rowIssues } = parseTitledCsv(text, translate);
    await importRows(rows, rowIssues, "file");
    if (fileRef.current) fileRef.current.value = "";
  };

  const setScore = async (item: Item, key: SignalKey, value: string) => {
    const payload = stripResult(item.payload) as RouterPayload;
    const next: RouterPayload = {
      ...payload,
      scores: { ...payload.scores, [key]: value === "" ? null : (Number(value) as Score) },
    };
    try {
      await store.update(item.id, { payload: next });
    } catch (err) {
      toast({ title: t("interactives.ui.scoreFailed"), description: apiErrorMessage(err), variant: "destructive" });
    }
  };

  const handleDelete = async (item: Item) => {
    try {
      await store.remove(item.id);
      toast({ title: t("interactives.ui.deleted"), description: item.title });
    } catch (err) {
      toast({ title: t("interactives.ui.deleteFailed"), description: apiErrorMessage(err), variant: "destructive" });
    }
  };

  const handleExport = () => {
    const header = [
      "title",
      "description",
      ...SIGNAL_KEYS.map((k) => t(`interactives.content.signals.${k}.label`)),
      ...SIGNAL_KEYS.map((k) => `${t(`interactives.content.signals.${k}.label`)} (${t("interactives.ui.unsure")})`),
      t("interactives.ui.consequential"),
      t("interactives.ui.namedOwner"),
      t("interactives.ui.route"),
      t("interactives.ui.gut"),
      t("interactives.ui.rationale"),
      t("interactives.ui.ownerWarning"),
      t("interactives.ui.revisitDate"),
      t("interactives.ui.sampleSet"),
    ];
    const yn = (v: boolean | null) => (v === true ? t("interactives.ui.yes") : v === false ? t("interactives.ui.no") : "");
    const rows = visible.map((i) => {
      const p = i.payload;
      return [
        sampleText(i.title, "title", i.demoSet),
        sampleText(i.description, "description", i.demoSet),
        ...SIGNAL_KEYS.map((k) => p.scores[k] ?? ""),
        ...SIGNAL_KEYS.map((k) => (p.unsure[k] ? t("interactives.ui.yes") : "")),
        yn(p.consequentialDecision),
        yn(p.namedOwner),
        i.resultLabel ? routeLabel(i.resultLabel as Route, t) : "",
        p.gutAnswer ? routeLabel(p.gutAnswer, t) : "",
        resultFor(p).summary,
        resultFor(p).ownerWarning ?? "",
        i.revisitDate ?? "",
        i.demoSet ?? "",
      ];
    });
    downloadCsv(`automation-router-backlog-${new Date().toISOString().slice(0, 10)}.csv`, header, rows);
    trackActivity("interactive_exported", "automation-router");
  };

  const filterOptions: { value: Filter; label: string }[] = [
    { value: "all", label: `${t("interactives.ui.allRoutes")} (${items.length})` },
    ...ROUTES.map((r) => ({ value: r as Filter, label: `${routeLabel(r, t)} (${counts[r]})` })),
    { value: "unrouted", label: `${t("interactives.ui.unrouted")} (${counts.unrouted})` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" disabled={!items.length || clearing || importing}
          onClick={() => setClearIds(items.map(item => item.id))} data-testid="button-clear-backlog">
          <Trash2 className="me-2 h-4 w-4" aria-hidden="true" />{t("interactives.ui.clearBacklog")}
        </Button>
      </div>
      <AlertDialog open={clearIds !== null} onOpenChange={open => { if (!open && !clearing) setClearIds(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader className="text-start sm:text-start">
            <AlertDialogTitle>{t("interactives.ui.clearTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("interactives.ui.clearDetail", { count: clearIds?.length ?? 0 })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearing}>{t("interactives.ui.cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={clearing} className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-clear-backlog" onClick={async event => {
                event.preventDefault();
                if (clearing || !clearIds?.length) return;
                setClearing(true);
                try {
                  const count = await store.clear(clearIds);
                  setClearIds(null);
                  setFilter("all");
                  toast({ title: t("interactives.ui.backlogCleared"), description: t("interactives.ui.clearedCount", { count }) });
                } catch (error) {
                  toast({ title: t("interactives.ui.clearFailed"), description: apiErrorMessage(error), variant: "destructive" });
                } finally {
                  setClearing(false);
                }
              }}>
              {clearing ? t("interactives.ui.clearing") : t("interactives.ui.clearBacklog")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader className="text-start sm:text-start">
            <AlertDialogTitle>{t("interactives.ui.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("interactives.ui.deleteDetail", { title: toDelete ? sampleText(toDelete.title, "title", toDelete.demoSet) : "" })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("interactives.ui.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toDelete) void handleDelete(toDelete);
                setToDelete(null);
              }}
              data-testid="button-confirm-delete-row"
            >
              {t("interactives.router.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Card>
        <CardContent className="grid gap-6 p-5 lg:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="backlog-paste">{t("interactives.ui.paste")}</Label>
            <Textarea
              id="backlog-paste"
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              data-testid="input-backlog-paste"
            />
            <Button onClick={handlePaste} disabled={!pasteText.trim() || importing} data-testid="button-add-lines">
              <ListPlus className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("interactives.ui.addBacklog")}
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor="backlog-file">{t("interactives.ui.uploadCsv")}</Label>
            <p className="text-sm text-muted-foreground">
              {t("interactives.ui.csvHelp")}
            </p>
            <input
              ref={fileRef}
              id="backlog-file"
              type="file"
              accept=".csv,text/csv"
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground"
              onChange={(e) => handleFile(e.target.files?.[0])}
              disabled={importing}
              data-testid="input-backlog-file"
            />
          </div>
          {issues.length > 0 && (
            <div
              className="lg:col-span-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
              role="alert"
              data-testid="list-import-issues"
            >
              <p className="mb-1 font-semibold">{t("interactives.ui.importIssues")}</p>
              <ul className="list-disc space-y-0.5 ps-5">
                {issues.slice(0, 20).map((issue, i) => (
                  <li key={i}>{issue.line > 0 ? t("interactives.ui.issueLine", { line: issue.line, message: issue.message }) : issue.message}</li>
                ))}
                {issues.length > 20 && <li>{t("interactives.ui.moreIssues", { count: issues.length - 20 })}</li>}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2" aria-label={t("interactives.ui.perRoute")} role="group">
        {ROUTES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setFilter(filter === r ? "all" : r)}
            aria-pressed={filter === r}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm font-semibold transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              ROUTE_STYLES[r].chip,
              filter === r && "ring-2 ring-foreground",
            )}
            data-testid={`button-count-${r}`}
          >
            {routeLabel(r, t)}: {counts[r]}
          </button>
        ))}
        <div className="ms-auto flex items-center gap-2">
          <Label htmlFor="route-filter" className="text-sm">
            {t("interactives.ui.show")}
          </Label>
          <Select dir={i18n.dir()} value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger id="route-filter" className="w-60" data-testid="select-route-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {filterOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={handleExport} disabled={visible.length === 0} data-testid="button-export-csv">
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            {t("interactives.router.exportCsv")}
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground" data-testid="text-backlog-empty">
            {t("interactives.router.emptyBacklog")}
          </CardContent>
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            {t("interactives.ui.noMatch")}{" "}
            <button type="button" className="underline" onClick={() => setFilter("all")}>
              {t("interactives.ui.showAll")}
            </button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[16rem] text-start">{t("interactives.ui.request")}</TableHead>
                  {SIGNAL_KEYS.map((k) => (
                    <TableHead key={k} className="text-start">
                      {t(`interactives.content.signals.${k}.label`)}
                    </TableHead>
                  ))}
                  <TableHead className="text-start">{t("interactives.ui.route")}</TableHead>
                  <TableHead className="text-start">{t("interactives.ui.flags")}</TableHead>
                  <TableHead className="text-end">{t("interactives.ui.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((item) => (
                  <TableRow key={item.id} data-testid={`row-backlog-${item.id}`}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onOpen(item.id)}
                        className="text-start font-medium text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
                      >
                        {sampleText(item.title, "title", item.demoSet)}
                      </button>
                      {item.description && <p className="line-clamp-2 text-xs text-muted-foreground">{sampleText(item.description, "description", item.demoSet)}</p>}
                    </TableCell>
                    {SIGNAL_KEYS.map((k) => (
                      <TableCell key={k}>
                        <select
                          aria-label={t("interactives.ui.signalFor", { signal: t(`interactives.content.signals.${k}.label`), title: sampleText(item.title, "title", item.demoSet) })}
                          value={item.payload.scores[k] ?? ""}
                          onChange={(e) => setScore(item, k, e.target.value)}
                          className="h-9 rounded-md border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          data-testid={`select-score-${k}-${item.id}`}
                        >
                          <option value="">–</option>
                          {[1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                        {item.payload.unsure[k] && <span className="ms-1 text-xs text-muted-foreground">{t("interactives.ui.unsure")}</span>}
                      </TableCell>
                    ))}
                    <TableCell>
                      <RouteBadge route={item.resultLabel as Route | null} testId={`badge-route-${item.id}`} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 text-xs">
                        {item.payload.result?.stop && (
                          <span className="inline-flex items-center gap-1 rounded border border-red-300 px-1.5 py-0.5 text-red-800 dark:border-red-800 dark:text-red-200">
                            <OctagonX className="h-3 w-3" aria-hidden="true" /> {t("interactives.ui.consequential")}
                          </span>
                        )}
                        {item.payload.result?.ownerMissing && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-300 px-1.5 py-0.5 text-amber-900 dark:border-amber-800 dark:text-amber-100">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" /> {t("interactives.ui.needsOwner")}
                          </span>
                        )}
                        {item.revisitDate && (
                          <span className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5">
                            <CalendarClock className="h-3 w-3" aria-hidden="true" /> {t("interactives.ui.revisit", { date: formatDate(item.revisitDate) })}
                          </span>
                        )}
                        {item.demoSet && <span className="rounded border px-1.5 py-0.5 text-muted-foreground">{t("interactives.ui.sample")}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-end whitespace-nowrap">
                      <Button variant="ghost" size="icon" onClick={() => onOpen(item.id)} aria-label={t("interactives.ui.openItem", { title: sampleText(item.title, "title", item.demoSet) })}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon" asChild>
                        <Link href={`/interactives/automation-router/card/${item.id}`} aria-label={t("interactives.ui.cardFor", { title: sampleText(item.title, "title", item.demoSet) })}>
                          <Printer className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setToDelete(item)}
                        aria-label={t("interactives.ui.deleteItem", { title: sampleText(item.title, "title", item.demoSet) })}
                        data-testid={`button-delete-${item.id}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </div>
  );
}
