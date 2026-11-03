import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  rungForScore,
  type Score,
  type SignalKey,
} from "@shared/interactives/automation-router/content";

export interface ScoreSuggestion {
  score: Score;
  reason: string;
}

interface SignalPickerProps {
  signal: SignalKey;
  score: Score | null;
  unsure: boolean;
  deciding: boolean;
  suggestion?: ScoreSuggestion | null;
  onScore: (score: Score) => void;
  onUnsure: (unsure: boolean) => void;
  onAcceptSuggestion: () => void;
  onDismissSuggestion: () => void;
}

const SCORES: Score[] = [1, 2, 3, 4];

export function SignalPicker({
  signal,
  score,
  unsure,
  deciding,
  suggestion,
  onScore,
  onUnsure,
  onAcceptSuggestion,
  onDismissSuggestion,
}: SignalPickerProps) {
  const { t, i18n } = useTranslation();
  const headingId = `signal-${signal}-heading`;
  const questionId = `signal-${signal}-question`;

  return (
    <section aria-labelledby={headingId} className="space-y-3" data-testid={`signal-${signal}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 id={headingId} className="text-base font-semibold text-foreground">
            {t(`interactives.content.signals.${signal}.label`)}
            {deciding && (
              <span className="ms-2 rounded bg-primary/15 px-1.5 py-0.5 text-xs font-medium text-foreground align-middle">
                {t("interactives.ui.deciding")}
              </span>
            )}
          </h3>
          <p id={questionId} className="text-sm text-muted-foreground">
            {t(`interactives.content.signals.${signal}.question`)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id={`unsure-${signal}`}
            checked={unsure}
            onCheckedChange={(v) => onUnsure(v === true)}
            data-testid={`checkbox-unsure-${signal}`}
          />
          <Label htmlFor={`unsure-${signal}`} className="text-sm font-normal">
            {t("interactives.ui.unsureScore")}
          </Label>
        </div>
      </div>

      <RadioGroupPrimitive.Root
        dir={i18n.dir()}
        value={score ? String(score) : ""}
        onValueChange={(v) => onScore(Number(v) as Score)}
        aria-labelledby={headingId}
        aria-describedby={questionId}
        className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
      >
        {SCORES.map((n) => {
          const isSuggested = suggestion?.score === n;
          return (
            <RadioGroupPrimitive.Item
              key={n}
              value={String(n)}
              className={cn(
                "group relative flex h-full flex-col items-start gap-1 rounded-lg border bg-card p-3 text-start text-sm transition-colors",
                "hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                "data-[state=checked]:border-primary data-[state=checked]:bg-primary/10 data-[state=checked]:ring-2 data-[state=checked]:ring-primary",
                isSuggested && "border-dashed border-primary",
              )}
              data-testid={`radio-${signal}-${n}`}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {n} · {t(`interactives.content.rungs.${rungForScore(n)}.label`)}
                </span>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary"
                />
              </span>
              <span className="text-foreground/90">{t(`interactives.content.signals.${signal}.anchors.${n}`)}</span>
              {isSuggested && (
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> {t("interactives.ui.aiSuggestion")}
                </span>
              )}
            </RadioGroupPrimitive.Item>
          );
        })}
      </RadioGroupPrimitive.Root>

      {suggestion && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-primary/60 bg-primary/5 p-2 text-sm"
          data-testid={`suggestion-${signal}`}
        >
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="flex-1 min-w-[12rem]">
            <span className="font-medium">{t("interactives.ui.aiSuggests", { value: suggestion.score })}</span>
            <span className="text-muted-foreground">{t("interactives.ui.confirmReason", { reason: suggestion.reason })}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={onAcceptSuggestion} data-testid={`button-accept-${signal}`}>
            {t("interactives.ui.use", { value: suggestion.score })}
          </Button>
          <Button size="sm" variant="ghost" onClick={onDismissSuggestion} data-testid={`button-dismiss-${signal}`}>
            {t("interactives.ui.dismiss")}
          </Button>
        </div>
      )}
    </section>
  );
}
