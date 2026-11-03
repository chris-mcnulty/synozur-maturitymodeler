import { useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useTranslation } from "react-i18next";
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
import type { InteractiveItemRecord, InteractiveItemsStore } from "@/hooks/use-interactive-items";
import { parseLines, parseTitledCsv, type ImportIssue } from "@shared/interactives/csv";
import {
  SIGNAL_KEYS,
  SIGNALS,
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
  const { t } = useTranslation();
  const { toast } = useToast();
  const [pasteText, setPasteText] = useState("");
  const [issues, setIssues] = useState<ImportIssue[]>([]);
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [toDelete, setToDelete] = useState<Item | null>(null);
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
      if (rowIssues.length === 0) toast({ title: "Nothing to import", description: `No requests were found in the ${source}.` });
      return;
    }
    setImporting(true);
    try {
      await store.bulkCreate(rows.map((r) => ({ ...r, payload: emptyRouterPayload() })));
      toast({
        title: `Added ${rows.length} ${rows.length === 1 ? "request" : "requests"}`,
        description:
          rowIssues.length > 0 ? `${rowIssues.length} ${rowIssues.length === 1 ? "row was" : "rows were"} skipped; see the list below.` : "Score each one in the table.",
      });
      return true;
    } catch (err) {
      toast({ title: "Import failed", description: apiErrorMessage(err), variant: "destructive" });
      return false;
    } finally {
      setImporting(false);
    }
  };

  const handlePaste = async () => {
    const { rows, issues: rowIssues } = parseLines(pasteText);
    const ok = await importRows(rows, rowIssues, "pasted text");
    if (ok) setPasteText("");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setIssues([{ line: 0, message: "The file is larger than 1 MB. Split it into smaller files." }]);
      return;
    }
    const text = await file.text();
    const { rows, issues: rowIssues } = parseTitledCsv(text);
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
      toast({ title: "Could not update score", description: apiErrorMessage(err), variant: "destructive" });
    }
  };

  const handleDelete = async (item: Item) => {
    try {
      await store.remove(item.id);
      toast({ title: "Request deleted", description: item.title });
    } catch (err) {
      toast({ title: "Could not delete", description: apiErrorMessage(err), variant: "destructive" });
    }
  };

  const handleExport = () => {
    const header = [
      "title",
      "description",
      ...SIGNAL_KEYS.map((k) => SIGNALS[k].label),
      ...SIGNAL_KEYS.map((k) => `${SIGNALS[k].label} unsure`),
      "Consequential decision",
      "Named owner",
      "Route",
      "Gut answer",
      "Rationale",
      "Owner warning",
      "Revisit date",
      "Sample set",
    ];
    const yn = (v: boolean | null) => (v === true ? "yes" : v === false ? "no" : "");
    const rows = visible.map((i) => {
      const p = i.payload;
      return [
        i.title,
        i.description,
        ...SIGNAL_KEYS.map((k) => p.scores[k] ?? ""),
        ...SIGNAL_KEYS.map((k) => (p.unsure[k] ? "yes" : "")),
        yn(p.consequentialDecision),
        yn(p.namedOwner),
        i.resultLabel ? routeLabel(i.resultLabel as Route) : "",
        p.gutAnswer ? routeLabel(p.gutAnswer) : "",
        p.result?.summary ?? "",
        p.result?.ownerWarning ?? "",
        i.revisitDate ?? "",
        i.demoSet ?? "",
      ];
    });
    downloadCsv(`automation-router-backlog-${new Date().toISOString().slice(0, 10)}.csv`, header, rows);
  };

  const filterOptions: { value: Filter; label: string }[] = [
    { value: "all", label: `All routes (${items.length})` },
    ...ROUTES.map((r) => ({ value: r as Filter, label: `${routeLabel(r)} (${counts[r]})` })),
    { value: "unrouted", label: `Not routed yet (${counts.unrouted})` },
  ];

  return (
    <div className="space-y-6">
      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this request?</AlertDialogTitle>
            <AlertDialogDescription>"{toDelete?.title}" will be removed. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toDelete) void handleDelete(toDelete);
                setToDelete(null);
              }}
              data-testid="button-confirm-delete-row"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Card>
        <CardContent className="grid gap-6 p-5 lg:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="backlog-paste">Paste requests, one per line</Label>
            <Textarea
              id="backlog-paste"
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              data-testid="input-backlog-paste"
            />
            <Button onClick={handlePaste} disabled={!pasteText.trim() || importing} data-testid="button-add-lines">
              <ListPlus className="mr-2 h-4 w-4" aria-hidden="true" />
              Add to backlog
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor="backlog-file">Upload a CSV</Label>
            <p className="text-sm text-muted-foreground">
              The first row must name the columns. A <span className="font-medium text-foreground">title</span> column is
              required; <span className="font-medium text-foreground">description</span> is optional.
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
              <p className="mb-1 font-semibold">Some rows were not imported</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {issues.slice(0, 20).map((issue, i) => (
                  <li key={i}>{issue.line > 0 ? `Line ${issue.line}: ${issue.message}` : issue.message}</li>
                ))}
                {issues.length > 20 && <li>…and {issues.length - 20} more.</li>}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2" aria-label="Requests per route" role="group">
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
            {routeLabel(r)}: {counts[r]}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <Label htmlFor="route-filter" className="text-sm">
            Show
          </Label>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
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
            No requests match this filter.{" "}
            <button type="button" className="underline" onClick={() => setFilter("all")}>
              Show all routes
            </button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[16rem]">Request</TableHead>
                  {SIGNAL_KEYS.map((k) => (
                    <TableHead key={k} className="whitespace-nowrap">
                      {SIGNALS[k].label}
                    </TableHead>
                  ))}
                  <TableHead>Route</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((item) => (
                  <TableRow key={item.id} data-testid={`row-backlog-${item.id}`}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onOpen(item.id)}
                        className="text-left font-medium text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
                      >
                        {item.title}
                      </button>
                      {item.description && <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}
                    </TableCell>
                    {SIGNAL_KEYS.map((k) => (
                      <TableCell key={k}>
                        <select
                          aria-label={`${SIGNALS[k].label} for ${item.title}`}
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
                        {item.payload.unsure[k] && <span className="ml-1 text-xs text-muted-foreground">unsure</span>}
                      </TableCell>
                    ))}
                    <TableCell>
                      <RouteBadge route={item.resultLabel as Route | null} testId={`badge-route-${item.id}`} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1 text-xs">
                        {item.payload.result?.stop && (
                          <span className="inline-flex items-center gap-1 rounded border border-red-300 px-1.5 py-0.5 text-red-800 dark:border-red-800 dark:text-red-200">
                            <OctagonX className="h-3 w-3" aria-hidden="true" /> Consequential decision
                          </span>
                        )}
                        {item.payload.result?.ownerMissing && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-300 px-1.5 py-0.5 text-amber-900 dark:border-amber-800 dark:text-amber-100">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Needs owner
                          </span>
                        )}
                        {item.revisitDate && (
                          <span className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5">
                            <CalendarClock className="h-3 w-3" aria-hidden="true" /> Revisit {formatDate(item.revisitDate)}
                          </span>
                        )}
                        {item.demoSet && <span className="rounded border px-1.5 py-0.5 text-muted-foreground">Sample</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="icon" onClick={() => onOpen(item.id)} aria-label={`Open ${item.title}`}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon" asChild>
                        <Link href={`/interactives/automation-router/card/${item.id}`} aria-label={`Routing card for ${item.title}`}>
                          <Printer className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setToDelete(item)}
                        aria-label={`Delete ${item.title}`}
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
