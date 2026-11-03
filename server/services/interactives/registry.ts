// Server-side registry of interactives: how each one validates and derives the
// stored fields of an item, and which sample sets it can load. Adding a new
// interactive means adding an entry here, one in the shared registry, and its
// page component.

import { getInteractive } from "@shared/interactives/registry";
import { deriveRouterItem, igniteDemoItems } from "@shared/interactives/automation-router/payload";
import { IGNITE_DEMO_SET } from "@shared/interactives/automation-router/content";

export interface DerivedItem {
  payload: Record<string, unknown>;
  resultLabel: string | null;
  revisitDate: string | null;
}

export interface SeedItem {
  title: string;
  description: string;
  payload: unknown;
}

export interface ServerInteractive {
  slug: string;
  /**
   * Validate the client payload and derive the stored payload and typed
   * columns. Throws a ZodError when the payload is invalid. Any client-sent
   * computed result is discarded and recomputed.
   */
  derive(rawPayload: unknown, ctx: { today: string; previous?: Record<string, unknown> | null }): DerivedItem;
  demoSets: Record<string, () => SeedItem[]>;
}

const automationRouter: ServerInteractive = {
  slug: "automation-router",
  derive(rawPayload, ctx) {
    const derived = deriveRouterItem(rawPayload, ctx);
    return {
      payload: derived.payload as unknown as Record<string, unknown>,
      resultLabel: derived.resultLabel,
      revisitDate: derived.revisitDate,
    };
  },
  demoSets: {
    [IGNITE_DEMO_SET]: igniteDemoItems,
  },
};

const SERVER_INTERACTIVES: Record<string, ServerInteractive> = {
  [automationRouter.slug]: automationRouter,
};

export function getServerInteractive(slug: string): ServerInteractive | undefined {
  if (!getInteractive(slug)) return undefined;
  return SERVER_INTERACTIVES[slug];
}
