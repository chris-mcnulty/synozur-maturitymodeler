import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { eq } from "drizzle-orm";
import { db } from "../../server/db";
import { interactiveGrounding, interactiveStarterPlans } from "../../shared/schema";
import { SeedHarness } from "./helpers/seed";
import { buildTestApp } from "./helpers/app";

const mocks = vi.hoisted(() => ({ call: vi.fn(), available: true }));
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
beforeAll(async () => {
  // Cold route-module compilation can exceed the default per-test timeout
  // when the whole suite transforms modules concurrently; do it in setup.
  registerRoutes = (await import("../../server/routes/interactive-routes")).registerInteractiveRoutes;
  [savedPointer] = await db.select().from(interactiveGrounding).where(eq(interactiveGrounding.slug, "automation-router"));
  admin = await harness.createUser("global_admin");
  owner = await harness.createUser("user");
  other = await harness.createUser("user");
  tenantAdmin = await harness.createUser("tenant_admin");
}, 30000);
afterAll(async () => {
  // Restore only the pointer changed by this suite; fixture user cascades remove its private documents/items.
  await db.delete(interactiveGrounding).where(eq(interactiveGrounding.slug, "automation-router"));
  if (savedPointer) await db.insert(interactiveGrounding).values(savedPointer);
  await db.delete(interactiveStarterPlans).where(eq(interactiveStarterPlans.userId, owner.id));
  await harness.cleanup();
});

describe.sequential("Automation Router grounded starters", () => {
  it("requires authentication and global-admin-only guide access", async () => {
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
    const generated = await request(server).post(path).send({ locale: "en" });
    expect(generated.status).toBe(200);
    expect(generated.body.plan.guideVersion).toBe("test-1");
    expect(generated.body.plan.content.sources).not.toContain("https://invented.example/not-in-guide");
    expect(generated.body.plan.content.sources).toContain("1. Rules");
    const calls = mocks.call.mock.calls.length;
    expect((await request(server).post(path).send({ locale: "en" })).body.plan.id).toBe(generated.body.plan.id);
    expect(mocks.call.mock.calls.length).toBe(calls);
    expect((await request(await app(other)).get(path)).status).toBe(404);
    expect((await request(await app(other)).post(path).send({})).status).toBe(404);
  });
  it("marks plans stale for changed inputs or active guide; supports restoring prior guide", async () => {
    const server = await app(owner), a = await app(admin);
    const path = `${itemsPath}/${itemId}/starter`;
    await request(server).patch(`${itemsPath}/${itemId}`).send({ description: "A changed procedure" });
    expect((await request(server).get(path)).body.stale).toBe(true);
    await request(server).post(path).send({});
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
    expect((await request(server).post(`${itemsPath}/${itemId}/starter`).send({ locale: "fr" })).status).toBe(503);
    const stop = await request(server).post(itemsPath).send({ title: "Screen candidates", payload: { ...payload, consequentialDecision: true } });
    mocks.call.mockResolvedValue(JSON.stringify(output("do_not_automate", "stop_alternative")));
    const generated = await request(server).post(`${itemsPath}/${stop.body.id}/starter`).send({});
    expect(generated.status).toBe(200);
    expect(generated.body.plan.content.starter.type).toBe("stop_alternative");
  });
  it("returns safety conflicts without saving a plan and fails explicitly without Foundry", async () => {
    const server = await app(owner);
    mocks.call.mockResolvedValue(JSON.stringify({ status: "blocked", reason: "Revisit the people-decision check." }));
    const blocked = await request(server).post(`${itemsPath}/${itemId}/starter`).send({ locale: "de" });
    expect(blocked.status).toBe(409);
    expect((await request(server).get(`${itemsPath}/${itemId}/starter?locale=de`)).body.plan).toBeNull();
    mocks.available = false;
    expect((await request(server).post(`${itemsPath}/${itemId}/starter`).send({ locale: "ar" })).status).toBe(503);
    mocks.available = true;
  });
});
