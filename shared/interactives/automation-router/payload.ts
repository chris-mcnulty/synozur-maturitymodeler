// Payload schema for saved Automation Router items. The server validates
// every write with this schema and recomputes the route itself, so a client
// can never store a route that disagrees with its scores.

import { z } from "zod";
import { ROUTES, SIGNAL_KEYS, IGNITE_DEMO_SEEDS, type Route, type SignalKey, type Score } from "./content";
import { routeRequest, type RouterInput, type RouterResult } from "./routing";

const scoreSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).nullable();

export const routerPayloadSchema = z
  .object({
    scores: z.object({
      taskShape: scoreSchema,
      dataGravity: scoreSchema,
      governance: scoreSchema,
      reuse: scoreSchema,
    }),
    unsure: z.object({
      taskShape: z.boolean(),
      dataGravity: z.boolean(),
      governance: z.boolean(),
      reuse: z.boolean(),
    }),
    consequentialDecision: z.boolean().nullable(),
    namedOwner: z.boolean().nullable(),
    gutAnswer: z.enum(ROUTES as unknown as [Route, ...Route[]]).nullable(),
  })
  .strict();

export type RouterPayload = z.infer<typeof routerPayloadSchema>;

/** What is persisted: the user's inputs plus the server-computed result. */
export interface StoredRouterPayload extends RouterPayload {
  result: RouterResult;
}

export function emptyRouterPayload(): RouterPayload {
  const scores = Object.fromEntries(SIGNAL_KEYS.map((k) => [k, null])) as Record<SignalKey, Score | null>;
  const unsure = Object.fromEntries(SIGNAL_KEYS.map((k) => [k, false])) as Record<SignalKey, boolean>;
  return { scores, unsure, consequentialDecision: null, namedOwner: null, gutAnswer: null };
}

export function toRouterInput(payload: RouterPayload): RouterInput {
  return {
    scores: payload.scores as RouterInput["scores"],
    unsure: payload.unsure,
    consequentialDecision: payload.consequentialDecision,
    namedOwner: payload.namedOwner,
  };
}

export function computeRouterPayload(payload: RouterPayload, today: string): StoredRouterPayload {
  return { ...payload, result: routeRequest(toRouterInput(payload), today) };
}

export interface DerivedRouterItem {
  payload: StoredRouterPayload;
  resultLabel: Route | null;
  revisitDate: string | null;
}

/**
 * Validate a client payload and derive what is stored. Used by the server for
 * every write and by the browser for items kept locally before sign-in.
 * Keeps an existing revisit date while the unsure step-down still applies so
 * editing an item does not keep pushing its revisit date out.
 */
export function deriveRouterItem(
  rawPayload: unknown,
  ctx: { today: string; previous?: unknown },
): DerivedRouterItem {
  const input = routerPayloadSchema.parse(stripResult(rawPayload));
  const stored = computeRouterPayload(input, ctx.today);
  const prevRevisit = (ctx.previous as StoredRouterPayload | null | undefined)?.result?.revisitDate ?? null;
  if (stored.result.revisitDate && prevRevisit) {
    stored.result = { ...stored.result, revisitDate: prevRevisit };
  }
  return { payload: stored, resultLabel: stored.result.route, revisitDate: stored.result.revisitDate };
}

/** Drop a previously computed `result` so a stored payload can be re-validated as input. */
export function stripResult(raw: unknown): unknown {
  if (raw && typeof raw === "object" && "result" in (raw as Record<string, unknown>)) {
    const { result: _ignored, ...rest } = raw as Record<string, unknown>;
    return rest;
  }
  return raw;
}

export function igniteDemoItems(): Array<{ title: string; description: string; payload: RouterPayload }> {
  return IGNITE_DEMO_SEEDS.map((seed) => ({
    title: seed.title,
    description: seed.description,
    payload: {
      scores: { ...seed.scores },
      unsure: { taskShape: false, dataGravity: false, governance: false, reuse: false },
      consequentialDecision: seed.consequentialDecision,
      namedOwner: seed.namedOwner,
      gutAnswer: seed.gutAnswer,
    },
  }));
}
