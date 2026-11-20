import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createHash, randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "../../server/db";
import * as schema from "../../shared/schema";
import { SeedHarness } from "./helpers/seed";
import { buildTestApp } from "./helpers/app";
import { registerAdminRoutes } from "../../server/routes/admin-routes";
import { registerGalaxyPortalRoutes } from "../../server/routes/galaxy/portal";

const harness = new SeedHarness("traffic");
const key = randomUUID();
const keyId = randomUUID();
const eventIds: string[] = [];
const visitIds: string[] = [];
let courseId: string;
let modelId: string;
let admin: any;
const at = new Date("2095-07-02T12:00:00Z");
function app(user: any = null) {
  const result = buildTestApp({user});
  registerAdminRoutes(result);
  registerGalaxyPortalRoutes(result);
  return result;
}
beforeAll(async () => {
  admin = await harness.createUser("global_admin");
  modelId = (await harness.createModel()).id;
  await db.insert(schema.galaxyPortalKeys).values({id:keyId,label:"Traffic integration test",keyHash:createHash("sha256").update(key).digest("hex")});
  const [course] = await db.insert(schema.courses).values({slug:harness.next(),title:"Traffic fixture course"}).returning();
  courseId = course.id;
  await db.insert(schema.assessments).values([
    {modelId,userId:admin.id,status:"completed",startedAt:at,completedAt:at},
    {modelId,userId:admin.id,status:"completed",startedAt:at,completedAt:at,isProxy:true},
  ]);
  await db.insert(schema.courseEnrollments).values({courseId,userId:admin.id,status:"completed",enrolledAt:at,startedAt:at,completedAt:at});
  await db.insert(schema.interactiveItems).values([
    {userId:admin.id,interactiveSlug:"automation-router",title:"Real fixture",payload:{},createdAt:at},
    {userId:admin.id,interactiveSlug:"automation-router",title:"Demo fixture",payload:{},createdAt:at,demoSet:"ignite-demo"},
  ]);
  for (const page of ["homepage","academy","course","assessment","automation_router"]) {
    const [row] = await db.insert(schema.trafficVisits).values({page,visitedAt:at}).returning();
    visitIds.push(row.id);
  }
}, 30000);
afterAll(async () => {
  if (eventIds.length) await db.delete(schema.trafficEvents).where(inArray(schema.trafficEvents.id,eventIds));
  if (visitIds.length) await db.delete(schema.trafficVisits).where(inArray(schema.trafficVisits.id,visitIds));
  await db.delete(schema.galaxyPortalKeys).where(eq(schema.galaxyPortalKeys.id,keyId));
  if (courseId) await db.delete(schema.courses).where(eq(schema.courses.id,courseId));
  await harness.cleanup();
});

describe("first-party traffic and central reporting", () => {
  it("records new page categories and strips referrer secrets", async () => {
    const origin = `https://${randomUUID()}.example.test`;
    const response = await request(app()).post("/api/traffic/track").send({page:"judgment_boundary",referrer:`${origin}/private?email=x#answers`});
    expect(response.status).toBe(200);
    const [row] = await db.select().from(schema.trafficVisits).where(eq(schema.trafficVisits.referrer,origin));
    if (row) visitIds.push(row.id);
    expect(row.referrer).toBe(origin);
    expect(row.page).toBe("judgment_boundary");
    expect((await request(app()).post("/api/traffic/track").send({page:"/results/private#answers"})).status).toBe(400);
  });
  it("records anonymous allowlisted actions once per event ID and rejects private data", async () => {
    const id = randomUUID();
    eventIds.push(id);
    const input = {id,event:"interactive_started",resourceId:"judgment-boundary"};
    expect((await request(app()).post("/api/traffic/activity").send({...input,email:"private@example.test"})).status).toBe(400);
    expect((await request(app()).post("/api/traffic/activity").send(input)).status).toBe(202);
    expect((await request(app()).post("/api/traffic/activity").send(input)).status).toBe(202);
    const rows = await db.select().from(schema.trafficEvents).where(eq(schema.trafficEvents.id,id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty("email");
    await db.update(schema.trafficEvents).set({occurredAt:at}).where(eq(schema.trafficEvents.id,id));
  });
  it("requires admin access for activity and retains portal key authorization", async () => {
    expect((await request(app()).get("/api/traffic/activity")).status).toBe(401);
    expect((await request(app()).get("/api/galaxy/v1/portal/traffic")).status).toBe(401);
    expect((await request(app()).get("/api/galaxy/v1/portal/traffic").set("X-Galaxy-Key","invalid")).status).toBe(401);
  });
  it("reports real stored outcomes separately from page visits, excluding proxies and demos", async () => {
    const response = await request(app(admin)).get("/api/traffic/activity?dateFrom=2095-07-02&dateTo=2095-07-02");
    expect(response.status).toBe(200);
    const byEvent = Object.fromEntries(response.body.byEvent.map((row: any) => [row.event,row.count]));
    expect(byEvent.assessment_started).toBe(1);
    expect(byEvent.assessment_completed).toBe(1);
    expect(byEvent.course_enrolled).toBe(1);
    expect(byEvent.course_completed).toBe(1);
    expect(byEvent.interactive_saved).toBe(1);
    expect(byEvent.interactive_started).toBe(1);
    const resource = response.body.byResource.find((row:any) => row.resourceId === modelId);
    expect(resource.byEvent).toEqual({assessment_started:1,assessment_completed:1});
    expect(resource.resourceName).toBeTruthy();
    const visits = await request(app(admin)).get("/api/traffic?dateFrom=2095-07-02&dateTo=2095-07-02");
    expect(visits.status).toBe(200);
    expect(visits.body.totalVisits).toBe(5);
    expect(visits.body.filterOptions.pages).toContain("academy");
    expect(visits.body.filterOptions.pages).toContain("judgment_boundary");
    const csv = await request(app(admin)).get("/api/traffic/export?dateFrom=2095-07-02&dateTo=2095-07-02&page=academy");
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('"academy"');
    expect(csv.text).not.toContain('"homepage"');
  });
  it("preserves the central feed envelope and old totals while adding matching activity", async () => {
    const response = await request(app()).get("/api/galaxy/v1/portal/traffic?from=2095-07-02T07:00:00Z&to=2095-07-03T06:59:59.999Z").set("Authorization",`ApiKey ${key}`);
    expect(response.status).toBe(200);
    expect(response.body.data.totalVisits).toBe(5);
    expect(response.body.data.reportingVersion).toBe(3);
    for (const field of ["from","to","byPage","byDate","byCountry","byDevice","byBrowser"]) expect(response.body.data).toHaveProperty(field);
    expect(response.body.data.bySection).toContainEqual({section:"interactives",count:1});
    const adminResult = await request(app(admin)).get("/api/traffic/activity?dateFrom=2095-07-02&dateTo=2095-07-02");
    expect(response.body.data.activity).toEqual(adminResult.body);
    expect(JSON.stringify(response.body)).not.toContain(admin.email);
  });
  it("returns replacement snapshots with inclusive UTC bounds and honest metric availability", async () => {
    const start = new Date("2096-01-02T00:00:00.000Z");
    const end = new Date("2096-01-03T00:00:00.000Z");
    for (const time of [+start - 1, +start, +end, +end + 1]) {
      const [row] = await db.insert(schema.trafficVisits)
        .values({page:"course",visitedAt:new Date(time)}).returning();
      visitIds.push(row.id);
    }
    const url = `/api/galaxy/v1/portal/traffic?from=${start.toISOString()}&to=${end.toISOString()}`;
    const first = (await request(app()).get(url).set("X-Galaxy-Key",key)).body.data;
    const repeat = (await request(app()).get(url).set("X-Galaxy-Key",key)).body.data;
    expect(first.totalVisits).toBe(2);
    expect(repeat.totalVisits).toBe(2);
    expect(first.snapshot.mode).toBe("replacement");
    expect(first.snapshot.key).toBe(repeat.snapshot.key);
    expect(first.reporting.timezone).toBe("UTC");
    expect(first.reporting.activityTimezone).toBe("America/Los_Angeles");
    expect(first.metrics.pageviews).toMatchObject({available:true,value:2});
    expect(first.metrics.uniqueVisitors).toMatchObject({available:false,value:null});
    expect(first.metrics.sessions).toMatchObject({available:false,value:null});
    expect(first.metrics.averageDurationSeconds).toMatchObject({available:false,value:null});
    for (const field of ["byPage","byDate","byCountry","byDevice","byBrowser","bySection"]) {
      expect(first[field].reduce((sum:number,row:any) => sum + row.count,0)).toBe(2);
    }
    expect(first.byCountry).toEqual([{country:"unknown",count:2}]);
    expect(first.byDate).toEqual([{date:"2096-01-02",count:1},{date:"2096-01-03",count:1}]);
    expect(first.activity.totalEvents).toBe(0);
    expect(first.coverage.byPage.find((row:any) => row.page === "course")).toBeTruthy();
    const empty = (await request(app()).get("/api/galaxy/v1/portal/traffic?from=2097-01-01&to=2097-01-02")
      .set("X-Galaxy-Key",key)).body.data;
    expect(empty.totalVisits).toBe(0);
    expect(empty.metrics.pageviews.value).toBe(0);
    expect(empty.metrics.uniqueVisitors.value).toBeNull();
  });
  it("rejects invalid/reversed reporting dates", async () => {
    expect((await request(app(admin)).get("/api/traffic?dateFrom=bad")).status).toBe(400);
    expect((await request(app(admin)).get("/api/traffic/activity?dateFrom=2095-07-03&dateTo=2095-07-02")).status).toBe(400);
    expect((await request(app()).get("/api/galaxy/v1/portal/traffic?from=2095-07-03&to=2095-07-02").set("X-Galaxy-Key",key)).status).toBe(400);
  });
});
