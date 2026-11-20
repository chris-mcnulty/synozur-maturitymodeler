import { describe, expect, it } from "vitest";
import { classifyTrafficPath, safeReferrerOrigin, trafficSection, TRAFFIC_PAGE_LABELS } from "../../shared/traffic";
import { parseTrafficDates, summarizeActivity } from "../../server/services/traffic-reporting";
import { browserActivitySchema } from "../../server/routes/traffic-activity-routes";

describe("privacy-safe route coverage", () => {
  it.each([
    ["/", "homepage"], ["/auth", "signup"], ["/courses", "courses"],
    ["/courses/private-course?email=secret@example.test", "course"], ["/my-courses", "my_courses"],
    ["/academies", "academies"], ["/academies/example", "academy"], ["/interactives", "interactives"],
    ["/interactives/automation-router", "automation_router"],
    ["/interactives/automation-router/present", "router_present"],
    ["/interactives/automation-router/card/private-record", "router_card"],
    ["/finops/judgment-boundary?utm_source=x#private-answers", "judgment_boundary"],
    ["/assessment/private-session", "assessment"], ["/results/private-session", "results"],
    ["/finops-for-ai-maturity-model/", "model"],
  ])("classifies %s without IDs or query data", (path, expected) => {
    expect(classifyTrafficPath(path)).toBe(expected);
    expect(TRAFFIC_PAGE_LABELS[expected]).toBeTruthy();
  });
  it.each(["/admin", "/admin/models", "/profile", "/me", "/insights", "/verify-email?token=secret",
    "/reset-password", "/oauth/consent", "/api/user", "/help", "/support"])("excludes %s", path => {
    expect(classifyTrafficPath(path)).toBeNull();
  });
  it("retains only referrer origin", () => {
    expect(safeReferrerOrigin("https://user:password@example.com/private?email=x#answers")).toBe("https://example.com");
    for (const value of [null, {}, "javascript:alert(1)", "not a url"]) expect(safeReferrerOrigin(value)).toBeNull();
  });
  it("groups all relevant sections", () => {
    expect(trafficSection("assessment")).toBe("assessments");
    expect(trafficSection("academy")).toBe("academies");
    expect(trafficSection("my_courses")).toBe("training");
    expect(trafficSection("router_card")).toBe("interactives");
    expect(trafficSection("signup")).toBe("account");
  });
});

describe("date ranges and honest activity aggregation", () => {
  it("includes Pacific calendar days and handles DST", () => {
    expect(parseTrafficDates("2026-11-20", "2026-11-20")).toEqual({
      from: new Date("2026-11-20T08:00:00Z"), until: new Date("2026-11-21T08:00:00Z"),
    });
    const spring = parseTrafficDates("2026-03-08", "2026-03-08")!;
    const fall = parseTrafficDates("2026-11-01", "2026-11-01")!;
    expect(+spring.until - +spring.from).toBe(23 * 3600000);
    expect(+fall.until - +fall.from).toBe(25 * 3600000);
  });
  it("rejects reversed and invalid dates", () => {
    for (const [from, to] of [["2026-02-30", "2026-03-01"], ["x", "2026-11-20"], ["2026-11-21", "2026-11-20"]]) {
      expect(parseTrafficDates(from, to)).toBeNull();
    }
  });
  it("keeps events, resource and source breakdowns without inflating visits", () => {
    const result = summarizeActivity([
      {event:"assessment_started",resourceType:"model",resourceId:"a",source:"record",date:"2026-11-20",count:3},
      {event:"assessment_completed",resourceType:"model",resourceId:"a",source:"record",date:"2026-11-20",count:2},
      {event:"interactive_started",resourceType:"interactive",resourceId:"automation-router",source:"browser",date:"2026-11-19",count:4},
    ]);
    expect(result.totalEvents).toBe(9);
    expect(result.byResource.find(r => r.resourceId === "a")?.byEvent).toEqual({assessment_started:3,assessment_completed:2});
    expect(result.timeSeries).toEqual([{date:"2026-11-19",count:4},{date:"2026-11-20",count:5}]);
    expect(result).not.toHaveProperty("totalVisits");
    expect(summarizeActivity([]).totalEvents).toBe(0);
  });
  it("accepts only allowlisted actions, never arbitrary properties or identities", () => {
    const base = {id:"123e4567-e89b-42d3-a456-426614174000",event:"interactive_started",resourceId:"judgment-boundary"};
    expect(browserActivitySchema.safeParse(base).success).toBe(true);
    for (const extra of [{email:"x"}, {answers:{}}, {url:"/#answers"}, {event:"registration_completed"}, {resourceId:"private-label"}]) {
      expect(browserActivitySchema.safeParse({...base,...extra}).success).toBe(false);
    }
    expect(browserActivitySchema.safeParse({...base,event:"router_local_saved"}).success).toBe(false);
  });
});
