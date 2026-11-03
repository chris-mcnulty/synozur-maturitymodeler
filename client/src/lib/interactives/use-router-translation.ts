import { useTranslation } from "react-i18next";
import type { StoredRouterPayload } from "@shared/interactives/automation-router/payload";
import { toRouterInput } from "@shared/interactives/automation-router/payload";
import { routeRequest, toIsoDate } from "@shared/interactives/automation-router/routing";
import type { RouterTranslate } from "@shared/interactives/automation-router/messages";
import { IGNITE_DEMO_SET, IGNITE_DEMO_SEEDS } from "@shared/interactives/automation-router/content";

/** Re-render text from inputs, never from the English sentences stored by the server. */
export function useRouterTranslation() {
  const { t, i18n } = useTranslation();
  const translate: RouterTranslate = (key, values) => t(key, values ?? {});
  // Translate only untouched built-in examples; never translate user-authored text.
  const sampleText = (value: string, field: "title" | "description", demoSet?: string | null) => {
    if (demoSet !== IGNITE_DEMO_SET) return value;
    const index = IGNITE_DEMO_SEEDS.findIndex((seed) => seed[field] === value);
    return index < 0 ? value : t(`interactives.samples.${index}.${field}`);
  };
  const resultFor = (payload: StoredRouterPayload) => {
    const result = routeRequest(toRouterInput(payload), toIsoDate(new Date()), translate);
    return { ...result, revisitDate: result.revisitDate ? payload.result?.revisitDate ?? result.revisitDate : null };
  };
  return { t, i18n, translate, resultFor, sampleText };
}
