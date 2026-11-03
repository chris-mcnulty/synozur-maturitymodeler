import type { LucideIcon } from "lucide-react";
import { Route as RouteIcon } from "lucide-react";
import { INTERACTIVES, type InteractiveDefinition } from "@shared/interactives/registry";
import { deriveRouterItem, igniteDemoItems } from "@shared/interactives/automation-router/payload";
import { IGNITE_DEMO_SET } from "@shared/interactives/automation-router/content";

export interface ClientDerivedItem {
  payload: unknown;
  resultLabel: string | null;
  revisitDate: string | null;
}

export interface ClientInteractive extends InteractiveDefinition {
  icon: LucideIcon;
  nameKey: string;
  descriptionKey: string;
  /** Same derivation the server applies; used for items kept in this browser. */
  derive(rawPayload: unknown, ctx: { today: string; previous?: unknown }): ClientDerivedItem;
  demoSets: Record<string, { label: string; items: () => Array<{ title: string; description: string; payload: unknown }> }>;
}

const CLIENT_EXTRAS: Record<string, Omit<ClientInteractive, keyof InteractiveDefinition>> = {
  "automation-router": {
    icon: RouteIcon,
    nameKey: "interactives.ui.name",
    descriptionKey: "interactives.ui.description",
    derive: (raw, ctx) => deriveRouterItem(raw, ctx),
    demoSets: {
      [IGNITE_DEMO_SET]: { label: "Ignite demo", items: igniteDemoItems },
    },
  },
};

export const CLIENT_INTERACTIVES: ClientInteractive[] = INTERACTIVES.filter((i) => CLIENT_EXTRAS[i.slug]).map(
  (i) => ({ ...i, ...CLIENT_EXTRAS[i.slug] }),
);

export function getClientInteractive(slug: string): ClientInteractive {
  const found = CLIENT_INTERACTIVES.find((i) => i.slug === slug);
  if (!found) throw new Error(`Unknown interactive: ${slug}`);
  return found;
}
