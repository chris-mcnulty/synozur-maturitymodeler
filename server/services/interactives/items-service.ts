// Data access for interactive items. Every query is scoped by user id and
// interactive slug; there is deliberately no cross-user read path.

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { interactiveItems, type InteractiveItem } from "@shared/schema";
import { toIsoDate } from "@shared/interactives/automation-router/routing";
import type { ServerInteractive } from "./registry";

export const MAX_ITEMS_PER_INTERACTIVE = 1000;
export const MAX_BULK_ITEMS = 200;

export class InteractiveItemLimitError extends Error {}

export interface ItemInput {
  title: string;
  description: string;
  payload?: unknown;
  demoSet?: string | null;
}

function today(): string {
  return toIsoDate(new Date());
}

export async function listItems(userId: string, slug: string): Promise<InteractiveItem[]> {
  return db
    .select()
    .from(interactiveItems)
    .where(and(eq(interactiveItems.userId, userId), eq(interactiveItems.interactiveSlug, slug)))
    .orderBy(asc(interactiveItems.createdAt), asc(interactiveItems.id));
}

export async function getItem(userId: string, slug: string, id: string): Promise<InteractiveItem | undefined> {
  const [row] = await db
    .select()
    .from(interactiveItems)
    .where(
      and(
        eq(interactiveItems.id, id),
        eq(interactiveItems.userId, userId),
        eq(interactiveItems.interactiveSlug, slug),
      ),
    )
    .limit(1);
  return row;
}

async function countItems(userId: string, slug: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(interactiveItems)
    .where(and(eq(interactiveItems.userId, userId), eq(interactiveItems.interactiveSlug, slug)));
  return row?.count ?? 0;
}

export async function createItems(
  userId: string,
  interactive: ServerInteractive,
  inputs: ItemInput[],
): Promise<InteractiveItem[]> {
  if (inputs.length === 0) return [];
  const existing = await countItems(userId, interactive.slug);
  if (existing + inputs.length > MAX_ITEMS_PER_INTERACTIVE) {
    throw new InteractiveItemLimitError(
      `You can keep up to ${MAX_ITEMS_PER_INTERACTIVE} items here. Delete some before adding more.`,
    );
  }
  const date = today();
  // Derive (validate) everything before writing anything.
  const rows = inputs.map((input) => {
    const derived = interactive.derive(input.payload, { today: date });
    return {
      userId,
      interactiveSlug: interactive.slug,
      title: input.title,
      description: input.description,
      demoSet: input.demoSet ?? null,
      payload: derived.payload,
      resultLabel: derived.resultLabel,
      revisitDate: derived.revisitDate,
    };
  });
  // Insert sequentially-timestamped rows so list order matches input order.
  const base = Date.now();
  const withTimes = rows.map((r, i) => {
    const at = new Date(base + i);
    return { ...r, createdAt: at, updatedAt: at };
  });
  return db.insert(interactiveItems).values(withTimes).returning();
}

export async function updateItem(
  userId: string,
  interactive: ServerInteractive,
  id: string,
  patch: { title?: string; description?: string; payload?: unknown },
): Promise<InteractiveItem | undefined> {
  const current = await getItem(userId, interactive.slug, id);
  if (!current) return undefined;
  const updates: Partial<typeof interactiveItems.$inferInsert> = { updatedAt: new Date() };
  if (patch.title !== undefined) updates.title = patch.title;
  if (patch.description !== undefined) updates.description = patch.description;
  if (patch.payload !== undefined) {
    const derived = interactive.derive(patch.payload, { today: today(), previous: current.payload });
    updates.payload = derived.payload;
    updates.resultLabel = derived.resultLabel;
    updates.revisitDate = derived.revisitDate;
  }
  const [row] = await db
    .update(interactiveItems)
    .set(updates)
    .where(
      and(
        eq(interactiveItems.id, id),
        eq(interactiveItems.userId, userId),
        eq(interactiveItems.interactiveSlug, interactive.slug),
      ),
    )
    .returning();
  return row;
}

export async function deleteItem(userId: string, slug: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(interactiveItems)
    .where(
      and(
        eq(interactiveItems.id, id),
        eq(interactiveItems.userId, userId),
        eq(interactiveItems.interactiveSlug, slug),
      ),
    )
    .returning({ id: interactiveItems.id });
  return rows.length > 0;
}

/** Delete only the confirmed snapshot, never another user's or a newly added item. */
export async function clearItems(userId: string, slug: string, ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const rows = await db.delete(interactiveItems).where(and(
    eq(interactiveItems.userId, userId),
    eq(interactiveItems.interactiveSlug, slug),
    inArray(interactiveItems.id, ids),
  )).returning({ id: interactiveItems.id });
  return rows.length;
}

export async function deleteDemoSet(userId: string, slug: string, demoSet: string): Promise<number> {
  const rows = await db
    .delete(interactiveItems)
    .where(
      and(
        eq(interactiveItems.userId, userId),
        eq(interactiveItems.interactiveSlug, slug),
        eq(interactiveItems.demoSet, demoSet),
      ),
    )
    .returning({ id: interactiveItems.id });
  return rows.length;
}

/** Replace the user's copy of a demo set with a fresh one (idempotent load). */
export async function loadDemoSet(
  userId: string,
  interactive: ServerInteractive,
  demoSet: string,
): Promise<InteractiveItem[]> {
  const factory = interactive.demoSets[demoSet];
  if (!factory) return [];
  await deleteDemoSet(userId, interactive.slug, demoSet);
  return createItems(
    userId,
    interactive,
    factory().map((seed) => ({ ...seed, demoSet })),
  );
}

