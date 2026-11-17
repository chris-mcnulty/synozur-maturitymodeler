import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Content } from "@shared/interactives/judgment-boundary/config";

export function StepActions({
  config,
  onBack,
  onNext,
  finish = false,
}: {
  config: Content;
  onBack: () => void;
  onNext: () => void;
  finish?: boolean;
}) {
  const copy = config.copy;
  return (
    <div className="jb-step-actions">
      <Button variant="outline" onClick={onBack}>
        <ArrowLeft className="me-1 h-4 w-4" aria-hidden="true" />{copy.back}
      </Button>
      <Button onClick={onNext}>
        {finish ? copy.finish : copy.next}<ArrowRight className="ms-1 h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
