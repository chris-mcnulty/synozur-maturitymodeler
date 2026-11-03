import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { GOVERNANCE_QUESTIONS } from "@shared/interactives/automation-router/content";

export interface BooleanSuggestion {
  value: boolean | null;
  reason: string;
}

type GovernanceKey = keyof typeof GOVERNANCE_QUESTIONS;

interface GovernanceChecksProps {
  consequentialDecision: boolean | null;
  namedOwner: boolean | null;
  suggestions: Partial<Record<GovernanceKey, BooleanSuggestion | null>>;
  onChange: (key: GovernanceKey, value: boolean | null) => void;
  onAcceptSuggestion: (key: GovernanceKey) => void;
  onDismissSuggestion: (key: GovernanceKey) => void;
}

function valueLabel(v: boolean | null) {
  return v === true ? "Yes" : v === false ? "No" : "Not sure";
}

function YesNo({
  id,
  question,
  value,
  onChange,
  suggestion,
  onAccept,
  onDismiss,
  danger,
}: {
  id: GovernanceKey;
  question: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  suggestion?: BooleanSuggestion | null;
  onAccept: () => void;
  onDismiss: () => void;
  danger?: boolean;
}) {
  const labelId = `gov-${id}-label`;
  const current = value === true ? "yes" : value === false ? "no" : "";
  return (
    <div className="space-y-2" data-testid={`governance-${id}`}>
      <p id={labelId} className="text-sm font-medium text-foreground">
        {question}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <RadioGroupPrimitive.Root
          value={current}
          onValueChange={(v) => onChange(v === "yes")}
          aria-labelledby={labelId}
          className="inline-flex gap-2"
          orientation="horizontal"
        >
          {(["yes", "no"] as const).map((opt) => (
            <RadioGroupPrimitive.Item
              key={opt}
              value={opt}
              className={cn(
                "min-w-16 rounded-md border bg-card px-4 py-1.5 text-sm font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                opt === "yes" && danger
                  ? "data-[state=checked]:border-red-700 data-[state=checked]:bg-red-700 data-[state=checked]:text-white"
                  : "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
              )}
              data-testid={`radio-${id}-${opt}`}
            >
              {opt === "yes" ? "Yes" : "No"}
            </RadioGroupPrimitive.Item>
          ))}
        </RadioGroupPrimitive.Root>
        {value !== null && (
          <Button variant="ghost" size="sm" onClick={() => onChange(null)} data-testid={`button-clear-${id}`}>
            Clear answer
          </Button>
        )}
      </div>
      {suggestion && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-primary/60 bg-primary/5 p-2 text-sm"
          data-testid={`suggestion-${id}`}
        >
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="flex-1 min-w-[12rem]">
            <span className="font-medium">AI suggests {valueLabel(suggestion.value)}</span>
            <span className="text-muted-foreground"> (not counted until you confirm): {suggestion.reason}</span>
          </span>
          {suggestion.value !== null && (
            <Button size="sm" variant="secondary" onClick={onAccept} data-testid={`button-accept-${id}`}>
              Use {valueLabel(suggestion.value)}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onDismiss} data-testid={`button-dismiss-${id}`}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}

export function GovernanceChecks({
  consequentialDecision,
  namedOwner,
  suggestions,
  onChange,
  onAcceptSuggestion,
  onDismissSuggestion,
}: GovernanceChecksProps) {
  return (
    <section aria-labelledby="governance-heading" className="space-y-4">
      <h3 id="governance-heading" className="text-base font-semibold text-foreground">
        Governance checks
      </h3>
      <YesNo
        id="consequentialDecision"
        question={GOVERNANCE_QUESTIONS.consequentialDecision}
        value={consequentialDecision}
        onChange={(v) => onChange("consequentialDecision", v)}
        suggestion={suggestions.consequentialDecision}
        onAccept={() => onAcceptSuggestion("consequentialDecision")}
        onDismiss={() => onDismissSuggestion("consequentialDecision")}
        danger
      />
      <YesNo
        id="namedOwner"
        question={GOVERNANCE_QUESTIONS.namedOwner}
        value={namedOwner}
        onChange={(v) => onChange("namedOwner", v)}
        suggestion={suggestions.namedOwner}
        onAccept={() => onAcceptSuggestion("namedOwner")}
        onDismiss={() => onDismissSuggestion("namedOwner")}
      />
    </section>
  );
}
