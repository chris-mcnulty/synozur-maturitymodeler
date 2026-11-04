import { randomUUID } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import { db } from "../../db";
import { interactiveStarterJobs as jobs, interactiveStarterPlans, interactiveItems, interactiveGrounding, users, type InteractiveItem } from "@shared/schema";
import { activeRouterGuide, assertStarterAllowed, generateStarter, readStarter, starterInput, ROUTER_SLUG, StarterError, recordStarterUsage } from "./router-starter-service";
import type { StarterTiming } from "@shared/interactives/automation-router/latency";
import { getItem } from "./items-service";
import { getCatalogEntry } from "./catalog-service";

type Job = typeof jobs.$inferSelect;
// A lost worker becomes a visible failure, never an automatic second AI call.
export const STARTER_JOB_TIMEOUT_MS = 15 * 60 * 1000;
const expiry = () => new Date(Date.now() + STARTER_JOB_TIMEOUT_MS);
const identity = (item: InteractiveItem, hash: string, locale: string, guideId: string) => and(
  eq(jobs.userId, item.userId), eq(jobs.itemId, item.id), eq(jobs.inputHash, hash),
  eq(jobs.locale, locale), eq(jobs.guideId, guideId),
);
const attemptWhere = (job: Job) => and(eq(jobs.id, job.id), eq(jobs.attempt, job.attempt), eq(jobs.status, "running"));

async function authorize(userId: string) {
  const [owner] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!owner || !(await getCatalogEntry(ROUTER_SLUG, owner))?.allowed)
    throw new StarterError(403, "This interactive is no longer available to your account.");
}

export function publicStarterJob(job?: Job | null) {
  return job ? { id: job.id, status: job.status, error: job.error, errorStatus: job.errorStatus,
    createdAt: job.createdAt, updatedAt: job.updatedAt } : null;
}

async function expireJob(job: Job) {
  if (job.status !== "running" && job.status !== "queued") return job;
  const [expired] = await db.update(jobs).set({
    status: "failed", error: "Starter generation was interrupted or timed out. Retry to start a new attempt.",
    errorStatus: 503, updatedAt: new Date(),
  }).where(and(eq(jobs.id, job.id), eq(jobs.attempt, job.attempt),
    eq(jobs.status, job.status), lte(jobs.expiresAt, new Date()))).returning();
  return expired ?? job;
}

/** Polls only the current owner/revision/locale/guide. GET never authorizes a new attempt. */
export async function readStarterJob(item: InteractiveItem, locale: string) {
  const guide = await activeRouterGuide();
  const { hash } = starterInput(item);
  const [stored] = guide ? await db.select().from(jobs).where(identity(item, hash, locale, guide.id)).limit(1) : [];
  const job = stored ? await expireJob(stored) : null;
  // A queued job was already authorized by POST; reconnect may dispatch it after a restart.
  if (job?.status === "queued") dispatchStarterJob(job);
  return { ...await readStarter(item, locale, { hash, guide }), job: publicStarterJob(job) };
}

/** authorizeUsage is the existing route/shared usage gate, not a quota implemented here.
 * Only the winning new/retry attempt invokes it; reconnect and duplicate POST do not. */
export async function startStarterJob(
  item: InteractiveItem, locale: string, retry: boolean, authorizeUsage: () => void | Promise<void>,
  onCached?: (timing: StarterTiming, modelName: string) => void,
) {
  const startedAt = performance.now();
  await authorize(item.userId);
  const { hash } = assertStarterAllowed(item);
  const guide = await activeRouterGuide();
  if (!guide?.content) throw new StarterError(503, "No active Automation Router grounding guide. Ask an Orion administrator to upload and activate one.");
  const existing = await readStarter(item, locale, { hash, guide });
  if (existing.plan && !existing.stale) {
    const elapsed = Math.round((performance.now() - startedAt) * 100) / 100;
    const timing: StarterTiming = {
      version: 1, cache: "hit", outcome: "ready", totalMs: elapsed,
      preparationMs: elapsed, foundryMs: 0, validationMs: 0, persistenceMs: 0,
      retryWaitMs: 0, attempts: 0, providerAttempts: 0,
    };
    if (onCached) onCached(timing, "azure-foundry:not-called");
    else recordStarterUsage(item.userId, "azure-foundry:not-called", timing);
    return { ...existing, job: null };
  }
  const job = await db.transaction(async (tx) => {
    const [created] = await tx.insert(jobs).values({
      userId: item.userId, itemId: item.id, inputHash: hash, locale, guideId: guide.id,
      attempt: randomUUID(), expiresAt: expiry(),
    }).onConflictDoNothing().returning();
    if (created) { await authorizeUsage(); return created; }
    // Serialize retry claims across instances; only one changes the attempt token.
    const [current] = await tx.select().from(jobs).where(identity(item, hash, locale, guide.id)).for("update");
    if (current.status === "failed" && retry) {
      await authorizeUsage();
      const [retried] = await tx.update(jobs).set({
        status: "queued", attempt: randomUUID(), error: null, errorStatus: null,
        expiresAt: expiry(), updatedAt: new Date(),
      }).where(eq(jobs.id, current.id)).returning();
      return retried;
    }
    return current;
  });
  const current = await expireJob(job);
  if (current.status === "queued") dispatchStarterJob(current);
  return { ...existing, job: publicStarterJob(current) };
}

function dispatchStarterJob(job: Job) {
  // The database claim, not this callback or an in-memory lock, ensures one worker.
  setImmediate(() => { void runStarterJob(job).catch(() => console.error("[router-starter-job] worker persistence failed")); });
}

export async function runStarterJob(queued: Job) {
  const [job] = await db.update(jobs).set({ status: "running", updatedAt: new Date() })
    .where(and(eq(jobs.id, queued.id), eq(jobs.attempt, queued.attempt), eq(jobs.status, "queued"),
      gt(jobs.expiresAt, new Date()))).returning();
  if (!job) return;
  try {
    await authorize(job.userId);
    const item = await getItem(job.userId, ROUTER_SLUG, job.itemId);
    if (!item) throw new StarterError(404, "Request not found.");
    await generateStarter(item, job.locale, {
      inputHash: job.inputHash, guideId: job.guideId, authorize: () => authorize(job.userId),
      persist: async (values) => db.transaction(async (tx) => {
        const [live] = await tx.select().from(jobs).where(attemptWhere(job)).for("update");
        if (!live || live.expiresAt.getTime() <= Date.now())
          throw new StarterError(409, "This generation attempt expired. Retry from the saved request.");
        // Serialize the final write with edits/deletions and guide activation.
        const [current] = await tx.select().from(interactiveItems).where(and(
          eq(interactiveItems.id, job.itemId), eq(interactiveItems.userId, job.userId),
        )).for("update");
        const [grounding] = await tx.select().from(interactiveGrounding)
          .where(eq(interactiveGrounding.slug, ROUTER_SLUG)).for("share");
        if (!current || assertStarterAllowed(current).hash !== job.inputHash || grounding?.documentId !== job.guideId)
          throw new StarterError(409, "The request or guide changed during generation. Review it and try again.");
        const [plan] = await tx.insert(interactiveStarterPlans).values(values).returning();
        await tx.update(jobs).set({ status: "succeeded", updatedAt: new Date() }).where(attemptWhere(job));
        return plan;
      }),
    });
    // Also completes a job that found an already saved matching plan.
    await db.update(jobs).set({ status: "succeeded", updatedAt: new Date() }).where(attemptWhere(job));
  } catch (error) {
    await db.update(jobs).set({
      status: "failed", error: error instanceof StarterError ? error.message : "Could not generate the starter. Retry from the saved request.",
      errorStatus: error instanceof StarterError ? error.status : 503, updatedAt: new Date(),
    }).where(attemptWhere(job));
  }
}
