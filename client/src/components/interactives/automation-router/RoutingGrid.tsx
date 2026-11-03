import React from "react";
import { useTranslation } from "react-i18next";
import { OctagonX } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SIGNAL_KEYS,
  RUNGS,
  rungForScore,
  type Score,
  type SignalKey,
} from "@shared/interactives/automation-router/content";
import { ROUTE_STYLES } from "./route-style";

interface RoutingGridProps {
  scores: Record<SignalKey, Score | null>;
  decidingSignals: SignalKey[];
  unsure?: Record<SignalKey, boolean>;
  stop: boolean;
  /** "stage" renders the high-contrast, large-type presentation version. */
  variant?: "compact" | "stage";
  /** When provided, cells become buttons that set the score. */
  onSelect?: (signal: SignalKey, score: Score) => void;
  className?: string;
}

const SCORES: Score[] = [1, 2, 3, 4];

/** 4×4 grid: signals as rows, rungs as columns; the selected cell per row is highlighted. */
export function RoutingGrid({
  scores,
  decidingSignals,
  unsure,
  stop,
  variant = "compact",
  onSelect,
  className,
}: RoutingGridProps) {
  const { t, i18n } = useTranslation();
  const stage = variant === "stage";
  return (
    <div dir={i18n.dir()} className={cn("w-full", className)} data-testid={`routing-grid-${variant}`}>
      <table className={cn("w-full table-fixed border-separate", stage ? "border-spacing-3" : "border-spacing-1")}>
        <colgroup>
          <col className={stage ? "w-[330px]" : "w-[34%]"} />
          {RUNGS.map((r) => (
            <col key={r} />
          ))}
        </colgroup>
        <caption className="sr-only">
          {t("interactives.ui.gridCaption")}
        </caption>
        <thead>
          <tr>
            <th scope="col" className="sr-only">
              {t("interactives.ui.signal")}
            </th>
            {RUNGS.map((r) => (
              <th
                key={r}
                scope="col"
                className={cn(
                  "text-center font-semibold",
                  stage ? "pb-2 text-[34px] text-white" : "text-xs text-muted-foreground",
                )}
              >
                {t(`interactives.content.rungs.${r}.label`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SIGNAL_KEYS.map((key) => {
            const deciding = !stop && decidingSignals.includes(key);
            return (
              <tr key={key}>
                <th
                  scope="row"
                  className={cn(
                    "text-start font-semibold",
                    stage ? "pe-4 text-[32px] leading-tight text-white" : "pe-2 text-xs text-foreground",
                  )}
                >
                  {t(`interactives.content.signals.${key}.label`)}
                  {unsure?.[key] && (
                    <span className={cn("ms-2 font-normal", stage ? "text-[26px] text-yellow-300" : "text-muted-foreground")}>
                      {t("interactives.ui.unsureParen")}
                    </span>
                  )}
                </th>
                {SCORES.map((n) => {
                  const selected = scores[key] === n;
                  const rung = rungForScore(n);
                  const label = t(`interactives.ui.${selected ? "selectedCell" : "cell"}`, {
                    signal: t(`interactives.content.signals.${key}.label`), score: n,
                    rung: t(`interactives.content.rungs.${rung}.label`),
                  });
                  const cellClass = cn(
                    "flex w-full items-center justify-center rounded-md font-bold transition-colors",
                    stage ? "h-[106px] text-[48px]" : "h-8 text-xs",
                    selected
                      ? ROUTE_STYLES[rung].cell
                      : stage
                        ? "bg-[#1d1d2b] text-[#9a9ab0] border-2 border-[#3a3a52]"
                        : "bg-muted text-muted-foreground",
                    selected && deciding && (stage ? "ring-[6px] ring-white" : "ring-2 ring-foreground"),
                    onSelect && "cursor-pointer hover:opacity-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-300",
                  );
                  return (
                    <td key={n} className="p-0">
                      {onSelect ? (
                        <button
                          type="button"
                          className={cellClass}
                          aria-label={label}
                          aria-pressed={selected}
                          onClick={() => onSelect(key, n)}
                          data-testid={`grid-cell-${key}-${n}`}
                        >
                          {n}
                        </button>
                      ) : (
                        <div className={cellClass} aria-label={label} role="img">
                          {n}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div
        className={cn(
          "flex items-center justify-center gap-3 rounded-md border-2 font-bold uppercase tracking-wide",
          stage ? "mx-3 mt-3 min-h-[100px] px-3 py-2 text-center text-[32px]" : "mt-1 min-h-8 px-2 py-1 text-center text-xs",
          stop
            ? "border-red-600 bg-red-700 text-white"
            : stage
              ? "border-dashed border-red-500/70 bg-transparent text-red-300"
              : "border-dashed border-red-400/60 text-red-700 dark:text-red-300",
        )}
        role="status"
        aria-label={t(`interactives.ui.${stop ? "stopActive" : "stopInactive"}`)}
        data-testid="grid-stop-zone"
      >
        <OctagonX className={stage ? "h-12 w-12" : "h-4 w-4"} aria-hidden="true" />
        {t(`interactives.ui.${stop ? "stopActive" : stage ? "stopStage" : "stopZone"}`)}
      </div>
    </div>
  );
}
