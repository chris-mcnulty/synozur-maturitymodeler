import { describe, expect, it } from "vitest";
import { buildTrafficSnapshot } from "../../server/services/traffic-snapshot";

const from = new Date("2026-11-01T07:00:00Z");
const to = new Date("2026-11-02T07:59:59.999Z");
const rows = [
  {page:"homepage",visitedAt:from,country:"US",deviceType:"desktop",browser:"Edge"},
  {page:"course",visitedAt:new Date("2026-11-02T07:00:00Z"),country:null,deviceType:null,browser:null},
];
describe("central replacement traffic snapshots", () => {
  it("keeps legacy fields and reconciles every breakdown including unknowns", () => {
    const result = buildTrafficSnapshot(rows, from, to, []);
    expect(result.totalVisits).toBe(2);
    for (const group of [result.byPage, result.byDate, result.byCountry,
      result.byDevice, result.byBrowser, result.bySection]) {
      expect(group.reduce((sum, row) => sum + Number(row.count), 0)).toBe(2);
    }
    expect(result.byCountry).toContainEqual({country:"unknown",count:1});
    expect(result.byDate).toEqual([{date:"2026-11-01",count:1},{date:"2026-11-02",count:1}]);
    expect(result.reporting.timezone).toBe("UTC");
    expect(result.reporting.window.bounds).toBe("inclusive");
    expect(result).not.toHaveProperty("activity");
  });
  it("identifies replacement windows without additive counts", () => {
    const first = buildTrafficSnapshot(rows, from, to, []);
    const repeat = buildTrafficSnapshot(rows, from, to, []);
    expect(first.snapshot.mode).toBe("replacement");
    expect(repeat.snapshot.key).toBe(first.snapshot.key);
    expect(repeat.totalVisits).toBe(first.totalVisits);
    expect(buildTrafficSnapshot(rows, from, new Date(+to + 1), []).snapshot.key).not.toBe(first.snapshot.key);
  });
  it("does not invent visitors, sessions, duration or historical coverage", () => {
    const result = buildTrafficSnapshot([], from, to, []);
    expect(result.metrics.pageviews).toMatchObject({available:true,value:0});
    for (const metric of [result.metrics.uniqueVisitors,result.metrics.sessions,result.metrics.averageDurationSeconds]) {
      expect(metric).toMatchObject({available:false,value:null});
    }
    expect(result.coverage).toMatchObject({firstObservedAt:null,lastObservedAt:null,completeness:"partial"});
    expect(result.reporting.filters.botsAndStaff).toContain("No reliable");
  });
  it("reports observed historical bounds independently of the requested window", () => {
    const coverage = [{page:"homepage",firstObservedAt:"2025-01-01T00:00:00.000Z",lastObservedAt:"2026-11-20T00:00:00.000Z"}];
    const result = buildTrafficSnapshot(rows, from, to, coverage);
    expect(result.coverage.byPage).toEqual(coverage);
    expect(result.coverage.firstObservedAt).toBe(coverage[0].firstObservedAt);
    expect(result.coverage.lastObservedAt).toBe(coverage[0].lastObservedAt);
    expect(result.metrics.pageviews.value).toBe(result.totalVisits);
  });
});
