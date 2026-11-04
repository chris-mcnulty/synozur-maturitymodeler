import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { eq } from "drizzle-orm";
import { db } from "../../server/db";
import { interactiveGrounding, interactiveStarterPlans, interactiveStarterJobs, interactiveItems, interactiveConfigurations } from "../../shared/schema";
import { starterInput, generateStarter } from "../../server/services/interactives/router-starter-service";
import { SeedHarness } from "./helpers/seed";
import { buildTestApp } from "./helpers/app";

const mocks = vi.hoisted(() => ({ call: vi.fn(), available: true, usage: vi.fn().mockResolvedValue({}) }));
// Mocked Foundry timings must not enter operational history.
vi.mock("../../server/storage", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../server/storage")>();
  vi.spyOn(original.storage, "createAiUsageLog").mockImplementation(mocks.usage);
  return original;
});
vi.mock("../../server/services/ai-providers/registry", () => ({
  providerRegistry: {
    get: () => ({ isAvailable: () => mocks.available, call: mocks.call }),
    getActiveConfig: async () => ({ providerId: "azure-foundry", modelId: "test" }),
    getAllProvidersInfo: () => [{ id: "azure-foundry", isAvailable: mocks.available }],
  },
}));

const harness = new SeedHarness("router-starters");
const guidePath = "/api/admin/interactives/automation-router/guides";
const itemsPath = "/api/interactives/automation-router/items";
let savedPointer: typeof interactiveGrounding.$inferSelect | undefined;
let savedConfiguration: typeof interactiveConfigurations.$inferSelect | undefined;
let admin: any, owner: any, other: any, tenantAdmin: any;
let guide1: string, guide2: string, itemId: string;
let registerRoutes: typeof import("../../server/routes/interactive-routes").registerInteractiveRoutes;
const payload = {
  scores: { taskShape: 3, dataGravity: 3, governance: 2, reuse: 3 },
  unsure: { taskShape: false, dataGravity: false, governance: false, reuse: false },
  consequentialDecision: false, namedOwner: true, gutAnswer: "prompt",
};
function output(route = "skill", type = "skill_request") {
  return { status: "ready", output: {
    route, headline: "Package a team skill", why: "A shared procedure benefits from consistent output.",
    where_to_build: "Confirm the approved skill builder with your platform owner.",
    before_you_start: ["Who owns the template?"],
    starter: { type, title: "Weekly report", text: "Create a weekly report skill using [approved template]. Produce a draft only. Have a person review every output." },
    first_experiment: { do: "Try three examples.", success_looks_like: "Consistent structure." },
    watch_for: { climb_if: "Governed actions are needed.", step_down_if: "Only one person uses it." },
    governance_notes: ["No sending or write-back."], flags: [], gut_check: "A skill is more repeatable than the gut answer.",
    sources: ["1. Rules", "https://invented.example/not-in-guide"],
  } };
}
async function app(user: any = null) {
  const server = buildTestApp({ user }); registerRoutes(server); return server;
}
// Existing safety/provenance checks now wait for the durable job's terminal result.
async function generate(server: any, path: string, body: any = {}) {
  const accepted = await request(server).post(path).send(body);
  if (accepted.status !== 202) return accepted;
  const result = await waitForJob(server, path, body.locale ?? "en");
  return { body: result.body, status: result.body.job?.status === "failed" ? result.body.job.errorStatus : 200 };
}
async function waitForJob(server: any, path: string, locale = "en") {
  for (let n = 0; n < 300; n++) {
    const response = await request(server).get(`${path}?locale=${locale}`);
    if (response.body.job?.status === "failed" || response.body.job?.status === "succeeded") return response;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error("Starter job did not finish");
}
beforeAll(async () => {
  // Cold route-module compilation can exceed the default per-test timeout
  // when the whole suite transforms modules concurrently; do it in setup.
  registerRoutes = (await import("../../server/routes/interactive-routes")).registerInteractiveRoutes;
  [savedPointer] = await db.select().from(interactiveGrounding).where(eq(interactiveGrounding.slug, "automation-router"));
  [savedConfiguration] = await db.select().from(interactiveConfigurations).where(eq(interactiveConfigurations.slug, "automation-router"));
  admin = await harness.createUser("global_admin");
  owner = await harness.createUser("user");
  other = await harness.createUser("user");
  tenantAdmin = await harness.createUser("tenant_admin");
}, 30000);
afterAll(async () => {
  // Restore only the pointer changed by this suite; fixture user cascades remove its private documents/items.
  await db.delete(interactiveGrounding).where(eq(interactiveGrounding.slug, "automation-router"));
  if (savedPointer) await db.insert(interactiveGrounding).values(savedPointer);
  await db.delete(interactiveConfigurations).where(eq(interactiveConfigurations.slug, "automation-router"));
  if (savedConfiguration) await db.insert(interactiveConfigurations).values(savedConfiguration);
  await db.delete(interactiveStarterPlans).where(eq(interactiveStarterPlans.userId, owner.id));
  await harness.cleanup();
});

describe.sequential("Automation Router grounded starters", () => {
  it("requires authentication and global-admin-only guide access", async () => {
    const latency = "/api/admin/interactives/automation-router/starter-latency";
    expect((await request(await app()).get(latency)).status).toBe(401);
    expect((await request(await app(owner)).get(latency)).status).toBe(401);
    expect((await request(await app(tenantAdmin)).get(latency)).status).toBe(401);
    const summary = await request(await app(admin)).get(latency);
    expect(summary.status).toBe(200);
    expect(summary.headers["cache-control"]).toBe("no-store");
    expect(summary.body.windowDays).toBe(30);
    expect(summary.body).not.toHaveProperty("recentLogs");
    expect((await request(await app()).get(guidePath)).status).toBe(401);
    expect((await request(await app(owner)).get(guidePath)).status).toBe(401);
    expect((await request(await app(tenantAdmin)).post(guidePath).send({})).status).toBe(401);
    expect((await request(await app()).post(`${itemsPath}/unknown/starter`).send({})).status).toBe(401);
  });
  it("uploads an immutable private draft and rejects unresolved platform placeholders", async () => {
    const server = await app(admin);
    const draft = await request(server).post(guidePath).send({
      name: "Draft guide", versionLabel: "test-unreviewed", content: "# Draft guide\n" + "| Platform | [verify] | [link] | [date] |\n".repeat(5),
    });
    expect(draft.status).toBe(201);
    expect(draft.body.fileUrl).toBe("");
    expect(draft.body.warnings).toHaveLength(1);
    expect((await request(server).post(`${guidePath}/${draft.body.id}/activate`).send({ reviewed: true })).status).toBe(409);
    const content = "# Test grounding\n## 1. Rules\nUse confirmed routes, draft-only starters, CARE and RAFT. Ask for missing details. Never send, rank people or write back. Confirm product availability.";
    const ready = await request(server).post(guidePath).send({ name: "Test guide", versionLabel: "test-1", content });
    expect(ready.status).toBe(201); guide1 = ready.body.id;
    const download = await request(server).get(`${guidePath}/${guide1}/download`);
    expect(download.text).toBe(content);
    expect((await request(server).post(`${guidePath}/${guide1}/activate`).send({ reviewed: false })).status).toBe(400);
    expect((await request(server).post(`${guidePath}/${guide1}/activate`).send({ reviewed: true })).status).toBe(200);
    const next = await request(server).post(guidePath).send({ name: "Next guide", versionLabel: "test-2", content: content + "\n## 2. Updated examples\nUse representative tests." });
    guide2 = next.body.id;
    expect((await request(server).get(guidePath)).body.activeId).toBe(guide1);
  });
  it("generates and saves a grounded plan, filters invented citations and reuses matching output", async () => {
    const server = await app(owner);
    const created = await request(server).post(itemsPath).send({ title: "Weekly report", description: "Team uses an approved template", payload });
    itemId = created.body.id;
    const path = `${itemsPath}/${itemId}/starter`;
    expect((await request(server).get(path)).body.plan).toBeNull();
    mocks.call.mockResolvedValue(JSON.stringify(output()));
    const generated = await generate(server, path, { locale: "en" });
    expect(generated.status).toBe(200);
    expect(generated.body.plan.guideVersion).toBe("test-1");
    expect(generated.body.plan.content.sources).not.toContain("https://invented.example/not-in-guide");
    expect(generated.body.plan.content.sources).toContain("1. Rules");
    const calls = mocks.call.mock.calls.length;
    expect((await request(server).post(path).send({ locale: "en" })).body.plan.id).toBe(generated.body.plan.id);
    expect(mocks.call.mock.calls.length).toBe(calls);
    const usage = mocks.usage.mock.calls.map(([row]) => row);
    const generatedTiming = usage.find((row) => row.starterTiming.cache === "miss");
    expect(generatedTiming.starterTiming).toMatchObject({ outcome: "ready", attempts: 1 });
    expect(generatedTiming.starterTiming.totalMs).toBeGreaterThan(0);
    const cachedUsage = usage.at(-1);
    expect(cachedUsage.starterTiming).toMatchObject({ cache: "hit", foundryMs: 0, attempts: 0, outcome: "ready" });
    expect(cachedUsage.estimatedCost).toBe(0);
    expect(Object.keys(cachedUsage.starterTiming).sort()).toEqual([
      "version", "cache", "outcome", "totalMs", "postMs", "preparationMs", "foundryMs",
      "validationMs", "persistenceMs", "retryWaitMs", "attempts", "providerAttempts",
    ].sort());
    expect((await request(await app(other)).get(path)).status).toBe(404);
    expect((await request(await app(other)).post(path).send({})).status).toBe(404);
  });
  it("finishes background jobs and cached POSTs even while usage-log writes never resolve", async () => {
    const fixtureOwner = await harness.createUser("user");
    const server = await app(fixtureOwner);
    const item = await request(server).post(itemsPath).send({ title: "Latency isolation", description: "Draft only", payload });
    const path = `${itemsPath}/${item.body.id}/starter`;
    mocks.call.mockResolvedValue(JSON.stringify(output()));
    for (const expectedCache of ["miss", "hit"]) {
      mocks.usage.mockImplementationOnce(() => new Promise(() => {}));
      const startedAt = performance.now();
      const response = await request(server).post(path).send({ locale: "en" }).timeout({ deadline: 1000 });
      const observedPostMs = performance.now() - startedAt;
      expect(response.status).toBe(expectedCache === "miss" ? 202 : 200);
      if (expectedCache === "miss") {
        const finished = await waitForJob(server, path);
        expect(finished.body.job.status).toBe("succeeded");
      }
      const measured = mocks.usage.mock.calls.at(-1)?.[0].starterTiming;
      expect(measured.cache).toBe(expectedCache);
      if (expectedCache === "hit") {
        expect(measured.postMs).toBeGreaterThanOrEqual(measured.totalMs);
        expect(measured.postMs).toBeLessThanOrEqual(observedPostMs);
      } else {
        // A 202 is acceptance, not the background generation's duration.
        expect(measured.postMs).toBeUndefined();
      }
      console.info("[router-starter-test] nonblocking POST observation", JSON.stringify({
        cache: expectedCache, clientObservedMs: Math.round(observedPostMs * 100) / 100,
        serviceMs: measured.totalMs, serverPostMs: measured.postMs, usageWritePending: true,
      }));
    }
    mocks.call.mockResolvedValueOnce(JSON.stringify({ status: "blocked", reason: "Recheck governance." }));
    mocks.usage.mockImplementationOnce(() => new Promise(() => {}));
    const blocked = await request(server).post(path).send({ locale: "fr" }).timeout({ deadline: 1000 });
    expect(blocked.status).toBe(202);
    const failed = await waitForJob(server, path, "fr");
    expect(failed.body.job.status).toBe("failed");
    expect(failed.body.job.errorStatus).toBe(409);
    expect(mocks.usage.mock.calls.at(-1)?.[0].starterTiming).toMatchObject({ outcome: "blocked", cache: "miss" });
  });
  it("marks plans stale for changed inputs or active guide; supports restoring prior guide", async () => {
    const server = await app(owner), a = await app(admin);
    const path = `${itemsPath}/${itemId}/starter`;
    await request(server).patch(`${itemsPath}/${itemId}`).send({ description: "A changed procedure" });
    expect((await request(server).get(path)).body.stale).toBe(true);
    await generate(server, path);
    expect((await request(server).get(path)).body.stale).toBe(false);
    await request(a).post(`${guidePath}/${guide2}/activate`).send({ reviewed: true });
    expect((await request(server).get(path)).body.stale).toBe(true);
    await request(a).post(`${guidePath}/${guide1}/activate`).send({ reviewed: true });
    expect((await request(server).get(path)).body.stale).toBe(false);
  });
  it("blocks Agent generation without an accountable owner and unanswered governance", async () => {
    const server = await app(owner);
    const agent = await request(server).post(itemsPath).send({ title: "Access agent", payload: {
      ...payload, namedOwner: null, scores: { taskShape: 4, dataGravity: 4, governance: 4, reuse: 4 },
    } });
    expect((await request(server).post(`${itemsPath}/${agent.body.id}/starter`).send({})).status).toBe(409);
    const unanswered = await request(server).post(itemsPath).send({ title: "Review request", payload: { ...payload, consequentialDecision: null } });
    expect((await request(server).post(`${itemsPath}/${unanswered.body.id}/starter`).send({})).status).toBe(409);
  });
  it("never accepts route overrides and preserves Stop as a safe alternative", async () => {
    const server = await app(owner);
    mocks.call.mockResolvedValue(JSON.stringify(output("agent", "agent_brief")));
    expect((await generate(server, `${itemsPath}/${itemId}/starter`, { locale: "fr" })).status).toBe(503);
    const stop = await request(server).post(itemsPath).send({ title: "Screen candidates", payload: { ...payload, consequentialDecision: true } });
    mocks.call.mockResolvedValue(JSON.stringify(output("do_not_automate", "stop_alternative")));
    const generated = await generate(server, `${itemsPath}/${stop.body.id}/starter`);
    expect(generated.status).toBe(200);
    expect(generated.body.plan.content.starter.type).toBe("stop_alternative");
  });
  it("returns safety conflicts without saving a plan and fails explicitly without Foundry", async () => {
    const server = await app(owner);
    mocks.call.mockResolvedValue(JSON.stringify({ status: "blocked", reason: "Revisit the people-decision check." }));
    const blocked = await generate(server, `${itemsPath}/${itemId}/starter`, { locale: "de" });
    expect(blocked.status).toBe(409);
    expect((await request(server).get(`${itemsPath}/${itemId}/starter?locale=de`)).body.plan).toBeNull();
    mocks.available = false;
    expect((await generate(server, `${itemsPath}/${itemId}/starter`, { locale: "ar" })).status).toBe(503);
    mocks.available = true;
  });
  it("records validation retries and cached service observations without content", async () => {
    const created = await request(await app(owner)).post(itemsPath).send({ title: "Timing retry fixture", payload });
    const [item] = await db.select().from(interactiveItems).where(eq(interactiveItems.id, created.body.id));
    mocks.call.mockReset().mockResolvedValueOnce(JSON.stringify(output("agent", "agent_brief")))
      .mockImplementationOnce(async (_prompt, options) => {
        options.onTransportTiming({ kind: "attempt", durationMs: 2, modelId: "test" });
        options.onTransportTiming({ kind: "retry_wait", durationMs: 1, modelId: "test" });
        options.onTransportTiming({ kind: "attempt", durationMs: 2, modelId: "test" });
        return JSON.stringify(output());
      });
    await generateStarter(item, "en");
    expect(mocks.call).toHaveBeenCalledTimes(2);
    expect(mocks.usage.mock.calls.at(-1)?.[0].starterTiming).toMatchObject({
      cache: "miss", outcome: "ready", attempts: 2, providerAttempts: 2, retryWaitMs: 1,
    });
    const cached = await generateStarter(item, "en");
    expect(cached.plan).not.toBeNull();
    expect(mocks.call).toHaveBeenCalledTimes(2);
    const usage = mocks.usage.mock.calls.at(-1)?.[0];
    expect(usage.starterTiming).toMatchObject({ cache: "hit", foundryMs: 0, attempts: 0, outcome: "ready" });
    expect(usage.estimatedCost).toBe(0);
    expect(Object.keys(usage.starterTiming).sort()).toEqual([
      "version", "cache", "outcome", "totalMs", "preparationMs", "foundryMs",
      "validationMs", "persistenceMs", "retryWaitMs", "attempts", "providerAttempts",
    ].sort());
    mocks.call.mockResolvedValue(JSON.stringify(output()));
  });
  it("does not regenerate after a fenced persistence failure or stale input", async () => {
    const created = await request(await app(owner)).post(itemsPath).send({ title: "Persistence timing fixture", payload });
    const [item] = await db.select().from(interactiveItems).where(eq(interactiveItems.id, created.body.id));
    mocks.call.mockClear().mockResolvedValue(JSON.stringify(output()));
    await expect(generateStarter(item, "en", {
      inputHash: starterInput(item).hash, guideId: guide1, authorize: async () => {},
      persist: async () => { throw new Error("DB unavailable"); },
    })).rejects.toThrow("DB unavailable");
    expect(mocks.call).toHaveBeenCalledTimes(1);
    expect(mocks.usage.mock.calls.at(-1)?.[0].starterTiming).toMatchObject({ outcome: "failed", attempts: 1 });
    mocks.call.mockClear().mockImplementationOnce(async () => {
      await db.update(interactiveItems).set({ description: "Changed during generation" }).where(eq(interactiveItems.id, item.id));
      return JSON.stringify(output());
    });
    await expect(generateStarter(item, "en")).rejects.toThrow("changed during generation");
    expect(mocks.call).toHaveBeenCalledTimes(1);
    expect(await db.select().from(interactiveStarterPlans).where(eq(interactiveStarterPlans.itemId, item.id))).toHaveLength(0);
    mocks.call.mockResolvedValue(JSON.stringify(output()));
  });
  it("reconnects through a new client without another generation, with owner and locale isolation", async () => {
    const server = await app(owner);
    const created = await request(server).post(itemsPath).send({ title: "Reconnect test", payload });
    const path = `${itemsPath}/${created.body.id}/starter`;
    let finish!: (value: string) => void;
    mocks.call.mockImplementationOnce(() => new Promise<string>((resolve) => { finish = resolve; }));
    const calls = mocks.call.mock.calls.length;
    const started = await request(server).post(path).send({});
    expect(started.status).toBe(202);
    // Simulate a refresh: a different Express client reads only saved server state.
    const refreshed = await app(owner);
    let status = await request(refreshed).get(path);
    for (let n = 0; !finish && n < 100; n++) {
      await new Promise((done) => setTimeout(done, 10));
      status = await request(refreshed).get(path);
    }
    expect(status.body.job.id).toBe(started.body.job.id);
    expect(status.body.job.status).toBe("running");
    expect((await request(refreshed).post(path).send({})).body.job.id).toBe(started.body.job.id);
    expect((await request(await app(other)).get(path)).status).toBe(404);
    expect((await request(await app(admin)).get(path)).status).toBe(404);
    expect((await request(refreshed).get(`${path}?locale=fr`)).body.job).toBeNull();
    finish(JSON.stringify(output()));
    const done = await waitForJob(refreshed, path);
    expect(done.body.job.status).toBe("succeeded");
    expect(done.body.plan).not.toBeNull();
    expect(mocks.call.mock.calls.length).toBe(calls + 1);
    expect((await request(await app(owner)).get(path)).body.plan.id).toBe(done.body.plan.id);
  });
  it("persists failures across reconnect and requires an explicit retry", async () => {
    const server = await app(owner), path = `${itemsPath}/${itemId}/starter`;
    // The previous safety test left a failed German job.
    const failed = await request(server).get(`${path}?locale=de`);
    expect(failed.body.job.status).toBe("failed");
    expect(failed.body.job.error).toContain("people-decision");
    const calls = mocks.call.mock.calls.length;
    expect((await request(server).post(path).send({ locale: "de" })).body.job.status).toBe("failed");
    expect(mocks.call.mock.calls.length).toBe(calls);
    mocks.call.mockResolvedValue(JSON.stringify(output()));
    const retried = await generate(server, path, { locale: "de", retry: true });
    expect(retried.body.job.status).toBe("succeeded");
    expect(retried.body.plan.locale).toBe("de");
  });
  it("fails abandoned attempts explicitly and fences late output after retry", async () => {
    const server = await app(owner);
    const created = await request(server).post(itemsPath).send({ title: "Interrupted test", payload });
    const path = `${itemsPath}/${created.body.id}/starter`;
    let finish!: (value: string) => void;
    mocks.call.mockImplementationOnce(() => new Promise<string>((resolve) => { finish = resolve; }));
    const started = await request(server).post(path).send({});
    for (let n = 0; !finish && n < 100; n++) await new Promise((done) => setTimeout(done, 10));
    expect(finish).toBeDefined();
    await db.update(interactiveStarterJobs).set({ expiresAt: new Date(0) }).where(eq(interactiveStarterJobs.id, started.body.job.id));
    const expired = await request(server).get(path);
    expect(expired.body.job.status).toBe("failed");
    expect(expired.body.job.error).toMatch(/interrupted or timed out/);
    mocks.call.mockResolvedValue(JSON.stringify(output()));
    const retried = await generate(server, path, { retry: true });
    expect(retried.body.job.status).toBe("succeeded");
    finish(JSON.stringify(output()));
    await new Promise((done) => setTimeout(done, 100));
    const plans = await db.select().from(interactiveStarterPlans).where(eq(interactiveStarterPlans.itemId, created.body.id));
    expect(plans).toHaveLength(1);
    expect((await request(server).get(path)).body.job.status).toBe("succeeded");
  });
  it("recovers an authorized queued job after a server restart without another POST", async () => {
    const server = await app(owner);
    const created = await request(server).post(itemsPath).send({ title: "Queued recovery", payload });
    const [item] = await db.select().from(interactiveItems).where(eq(interactiveItems.id, created.body.id));
    // Persisted queued state represents a process stopping between commit and dispatch.
    const [queued] = await db.insert(interactiveStarterJobs).values({
      itemId: item.id, userId: owner.id, inputHash: starterInput(item).hash, locale: "en",
      guideId: guide1, attempt: "queued-before-restart", expiresAt: new Date(Date.now() + 60000),
    }).returning();
    mocks.call.mockResolvedValue(JSON.stringify(output()));
    const result = await waitForJob(server, `${itemsPath}/${item.id}/starter`);
    expect(result.body.job.id).toBe(queued.id);
    expect(result.body.job.status).toBe("succeeded");
  });
  it("reuses the original plan when returning to a previously generated revision", async () => {
    const server = await app(owner);
    const created = await request(server).post(itemsPath).send({ title: "Revision A", payload });
    const path = `${itemsPath}/${created.body.id}/starter`;
    const original = await generate(server, path);
    await request(server).patch(`${itemsPath}/${created.body.id}`).send({ title: "Revision B" });
    await generate(server, path);
    await request(server).patch(`${itemsPath}/${created.body.id}`).send({ title: "Revision A" });
    const calls = mocks.call.mock.calls.length;
    const restored = await request(server).get(path);
    expect(restored.body.stale).toBe(false);
    expect(restored.body.plan.id).toBe(original.body.plan.id);
    expect((await request(server).post(path).send({})).body.plan.id).toBe(original.body.plan.id);
    expect(mocks.call.mock.calls.length).toBe(calls);
  });
  it("rejects in-flight output if publication is revoked before saving", async () => {
    const server = await app(owner);
    const created = await request(server).post(itemsPath).send({ title: "Access change", payload });
    const path = `${itemsPath}/${created.body.id}/starter`;
    let finish!: (value: string) => void;
    mocks.call.mockImplementationOnce(() => new Promise<string>((resolve) => { finish = resolve; }));
    const started = await request(server).post(path).send({});
    for (let n = 0; !finish && n < 100; n++) await new Promise((done) => setTimeout(done, 10));
    await db.insert(interactiveConfigurations).values({ slug: "automation-router", status: "disabled" })
      .onConflictDoUpdate({ target: interactiveConfigurations.slug, set: { status: "disabled" } });
    expect((await request(server).get(path)).status).toBe(404);
    finish(JSON.stringify(output()));
    let state: any;
    for (let n = 0; n < 100; n++) {
      [state] = await db.select().from(interactiveStarterJobs).where(eq(interactiveStarterJobs.id, started.body.job.id));
      if (state.status === "failed") break;
      await new Promise((done) => setTimeout(done, 10));
    }
    expect(state.status).toBe("failed");
    expect(state.errorStatus).toBe(403);
    expect(await db.select().from(interactiveStarterPlans).where(eq(interactiveStarterPlans.itemId, created.body.id))).toHaveLength(0);
  });
});
