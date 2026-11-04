import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { eq } from "drizzle-orm";
import { db } from "../../server/db";
import { interactiveConfigurations, tenants } from "../../shared/schema";
import { defaultInteractiveSettings } from "../../shared/interactives/catalog";
import { SeedHarness } from "./helpers/seed";
import { buildTestApp } from "./helpers/app";

const harness = new SeedHarness("interactive-catalog");
const slug = "automation-router";
const base = `/api/interactives/${slug}`;
const adminPath = `/api/admin/interactives/${slug}`;
let saved: typeof interactiveConfigurations.$inferSelect | undefined;
let admin: any, member: any, outsider: any, tenantAdmin: any, tenant: any;
let registerRoutes: typeof import("../../server/routes/interactive-routes").registerInteractiveRoutes;
function app(user: any = null) {
  const server = buildTestApp({ user }); registerRoutes(server); return server;
}
async function configure(overrides = {}) {
  return request(app(admin)).put(adminPath).send({ ...defaultInteractiveSettings(), ...overrides });
}
beforeAll(async () => {
  registerRoutes = (await import("../../server/routes/interactive-routes")).registerInteractiveRoutes;
  [saved] = await db.select().from(interactiveConfigurations).where(eq(interactiveConfigurations.slug, slug));
  admin = await harness.createUser("global_admin");
  member = await harness.createUser("user");
  outsider = await harness.createUser("user");
  tenantAdmin = await harness.createUser("tenant_admin");
  [tenant] = await db.insert(tenants).values({ name: harness.next() }).returning();
  member = { ...member, tenantId: tenant.id };
}, 30000);
afterAll(async () => {
  await db.delete(interactiveConfigurations).where(eq(interactiveConfigurations.slug, slug));
  if (saved) await db.insert(interactiveConfigurations).values(saved);
  if (tenant) await db.delete(tenants).where(eq(tenants.id, tenant.id));
  await harness.cleanup();
});

describe.sequential("Interactive catalog API and access enforcement", () => {
  it("limits management to global administrators", async () => {
    for (const user of [null, member, tenantAdmin]) {
      expect((await request(app(user)).get("/api/admin/interactives")).status).toBe(401);
      expect((await request(app(user)).put(adminPath).send(defaultInteractiveSettings())).status).toBe(401);
    }
    const result = await request(app(admin)).get("/api/admin/interactives");
    expect(result.status).toBe(200);
    expect(result.body.tenants).toContainEqual({ id: tenant.id, name: tenant.name });
  });
  it("persists listing edits, including clearing overrides", async () => {
    const updated = await configure({ title: "Catalog integration test", description: "Custom description", featured: false, sortOrder: 9 });
    expect(updated.status).toBe(200);
    const catalog = await request(app()).get("/api/interactives/catalog");
    const entry = catalog.body.interactives.find((i: any) => i.slug === slug);
    expect(entry).toMatchObject({ title: "Catalog integration test", description: "Custom description", featured: false, sortOrder: 9 });
    expect(catalog.headers["cache-control"]).toContain("no-store");
    expect((await configure()).body.titleOverride).toBeNull();
  });
  it("requires sign-in across item, AI and starter APIs, not just the listing", async () => {
    expect((await configure({ audience: "signed_in" })).status).toBe(200);
    const anon = app();
    const access = await request(anon).get(`${base}/access`);
    expect(access.body).toEqual({ allowed: false, reason: "sign_in_required" });
    const catalog = await request(anon).get("/api/interactives/catalog");
    expect(catalog.body.interactives.find((i: any) => i.slug === slug).allowed).toBe(false);
    expect((await request(anon).get(`${base}/ai-status`)).status).toBe(401);
    expect((await request(anon).get(`${base}/items`)).status).toBe(401);
    expect((await request(anon).post(`${base}/items/test/starter`).send({ locale: "en" })).status).toBe(401);
    expect((await request(app(member)).get(`${base}/access`)).body.allowed).toBe(true);
    expect((await request(app(member)).get(`${base}/items`)).status).toBe(200);
  });
  it("restricts tenants and does not expose allowed-tenant IDs in public catalogs", async () => {
    expect((await configure({ audience: "selected_tenants", tenantIds: [tenant.id] })).status).toBe(200);
    expect((await request(app(member)).get(`${base}/access`)).body.allowed).toBe(true);
    const ownCatalog = await request(app(member)).get("/api/interactives/catalog");
    expect(ownCatalog.body.interactives.find((i: any) => i.slug === slug).tenantIds).toEqual([]);
    for (const user of [outsider, tenantAdmin]) {
      expect((await request(app(user)).get(`${base}/items`)).status).toBe(403);
      expect((await request(app(user)).get("/api/interactives/catalog")).body.interactives.some((i: any) => i.slug === slug)).toBe(false);
    }
    expect((await request(app()).get("/api/interactives/catalog")).body.interactives.some((i: any) => i.slug === slug)).toBe(false);
  });
  it("rejects invalid policies, unknown tenants and unknown tools", async () => {
    expect((await configure({ audience: "selected_tenants", tenantIds: [] })).status).toBe(400);
    expect((await configure({ audience: "selected_tenants", tenantIds: ["missing-test-tenant"] })).status).toBe(400);
    expect((await configure({ sortOrder: -5 })).status).toBe(400);
    expect((await request(app(admin)).put("/api/admin/interactives/not-a-tool").send(defaultInteractiveSettings())).status).toBe(404);
    expect((await request(app()).get("/api/interactives/not-a-tool/access")).status).toBe(404);
  });
  it.each(["draft", "disabled"])("blocks %s tool endpoints but allows explicit global-admin preview", async (status) => {
    expect((await configure({ status })).status).toBe(200);
    const server = app(member);
    const requests = [
      request(server).get(`${base}/items`),
      request(server).post(`${base}/items`).send({}),
      request(server).patch(`${base}/items/not-an-item`).send({ title: "blocked" }),
      request(server).delete(`${base}/items/not-an-item`),
      request(server).post(`${base}/items/bulk`).send({ items: [] }),
      request(server).post(`${base}/suggest`).send({}),
      request(server).post(`${base}/demo-sets/ignite`).send({}),
      request(server).delete(`${base}/demo-sets/ignite`),
      request(server).get(`${base}/items/not-an-item/starter`),
      request(server).post(`${base}/items/not-an-item/starter`).send({ locale: "en" }),
    ];
    for (const result of await Promise.all(requests)) expect(result.status).toBe(404);
    expect((await request(server).get(`${base}/access`)).body.reason).toBe("not_available");
    expect((await request(app(admin)).get(`${base}/access`)).body).toEqual({ allowed: true, reason: "admin_preview" });
    expect((await request(app()).get("/api/interactives/catalog")).body.interactives.some((i: any) => i.slug === slug)).toBe(false);
    // Global admin can still manage the disabled tool and its grounding separately.
    expect((await request(app(admin)).get("/api/admin/interactives/automation-router/guides")).status).toBe(200);
  });
});
