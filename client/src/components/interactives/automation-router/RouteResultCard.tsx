import { AlertTriangle, ArrowDown, ArrowUp, CalendarClock, OctagonX } from "lucide-react";
import i18n from "@/lib/i18n";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { RouterResult } from "@shared/interactives/automation-router/routing";
import {
  SIGNAL_KEYS,
  routeLabel,
  type Route,
} from "@shared/interactives/automation-router/content";
import { ROUTE_STYLES } from "./route-style";
import { RouteBadge } from "./RouteBadge";

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(i18n.resolvedLanguage ?? i18n.language, { year: "numeric", month: "long", day: "numeric" });
}

export function RouteResultCard({
  result,
  gutAnswer,
  className,
}: {
  result: RouterResult;
  gutAnswer: Route | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const route = result.route;
  return (
    <Card className={cn("overflow-hidden", className)} data-testid="card-route-result">
      <div
        className={cn("px-5 py-4", route ? ROUTE_STYLES[route].solid : "bg-muted text-foreground")}
        aria-live="polite"
      >
        <p className="text-xs font-semibold uppercase tracking-wide opacity-90">{t("interactives.ui.route")}</p>
        <p className="text-2xl font-bold leading-tight" data-testid="text-route">
          {route ? routeLabel(route, t) : t("interactives.ui.unrouted")}
        </p>
        {route && route !== "do_not_automate" && (
          <p className="mt-1 text-sm opacity-95">{t(`interactives.content.rungs.${route}.description`)}</p>
        )}
      </div>
      <CardContent className="space-y-4 p-5">
        <p className="text-sm text-foreground" data-testid="text-route-summary">
          {result.summary}
        </p>

        {result.stop && result.humanInTheLoopAlternative && (
          <div className="flex gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100" data-testid="alert-stop">
            <OctagonX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">{t("interactives.ui.alternative")}</p>
              <p>{result.humanInTheLoopAlternative}</p>
            </div>
          </div>
        )}

        {result.ownerWarning && (
          <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100" data-testid="alert-owner">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="font-medium">{result.ownerWarning}</p>
          </div>
        )}

        {result.revisitDate && (
          <div className="flex gap-2 rounded-md border p-3 text-sm" data-testid="text-revisit">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <span className="font-semibold">{t("interactives.ui.revisit", { date: formatDate(result.revisitDate) })}</span>{" "}
              {t("interactives.ui.revisitReason")}
            </p>
          </div>
        )}

        <div>
          <h4 className="mb-1 text-sm font-semibold text-foreground">{t("interactives.ui.whySignals")}</h4>
          <ul className="space-y-1 text-sm">
            {SIGNAL_KEYS.map((k) => (
              <li
                key={k}
                className={cn(
                  "rounded px-2 py-1",
                  result.decidingSignals.includes(k) ? "bg-primary/10 font-medium text-foreground" : "text-muted-foreground",
                )}
                data-testid={`text-rationale-${k}`}
              >
                {result.signalRationales[k]}
              </li>
            ))}
          </ul>
          {result.decidingSignals.length > 0 && (
            <p className="mt-2 text-sm" data-testid="text-deciding">
              <span className="font-semibold">{t("interactives.ui.deciding")}:</span>{" "}
              {new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language).format(result.decidingSignals.map((k) => t(`interactives.content.signals.${k}.label`)))}
            </p>
          )}
        </div>

        {(result.whatWouldChange.up || result.whatWouldChange.down) && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-foreground">{t("interactives.ui.whatChanges")}</h4>
            <ul className="space-y-1 text-sm">
              {result.whatWouldChange.up && (
                <li className="flex gap-2" data-testid="text-change-up">
                  <ArrowUp className="mt-0.5 h-4 w-4 shrink-0" aria-label={t("interactives.ui.up")} />
                  {result.whatWouldChange.up}
                </li>
              )}
              {result.whatWouldChange.down && (
                <li className="flex gap-2" data-testid="text-change-down">
                  <ArrowDown className="mt-0.5 h-4 w-4 shrink-0" aria-label={t("interactives.ui.down")} />
                  {result.whatWouldChange.down}
                </li>
              )}
            </ul>
          </div>
        )}

        {gutAnswer && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm" data-testid="text-gut-vs-routed">
            <span className="text-muted-foreground">{t("interactives.ui.gut")}</span>
            <RouteBadge route={gutAnswer} />
            <span className="text-muted-foreground">{t("interactives.ui.routed")}</span>
            <RouteBadge route={route} />
            {route && (
              <span className="font-medium">{t(`interactives.ui.${gutAnswer === route ? "agree" : "disagree"}`)}</span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

