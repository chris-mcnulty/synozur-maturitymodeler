import { describe, expect, it } from "vitest";
import { summarizeStarterTimings, type StarterTiming } from "../../shared/interactives/automation-router/latency";
import { insertAiUsageLogSchema } from "../../shared/schema";

const base: StarterTiming = {
  version: 1, cache: "miss", outcome: "ready", totalMs: 100,
  preparationMs: 5, foundryMs: 80, validationMs: 5, persistenceMs: 10,
  retryWaitMs: 0, attempts: 1, providerAttempts: 1,
};
describe("Content-free starter latency summaries", () => {
  it("reports an honest empty window, never an invented estimate", () => {
    expect(summarizeStarterTimings([])).toEqual({
      windowDays: 30, sampleLimit: 1000, sampledRuns: 0, groups: [], latestAt: null,
    });
  });
  it("separates cache hits, new generations, blocks and failures with nearest-rank percentiles", () => {
    const createdAt = new Date("2026-11-04T00:00:00Z");
    const summary = summarizeStarterTimings([
      { timing: { ...base, postMs: 150 }, createdAt },
      { timing: { ...base, totalMs: 300 }, createdAt },
      { timing: { ...base, cache: "hit", totalMs: 5, foundryMs: 0, attempts: 0 }, createdAt },
      { timing: { ...base, outcome: "failed" }, createdAt },
      { timing: { ...base, cache: "unchecked", outcome: "blocked" }, createdAt },
    ]);
    expect(summary.groups).toHaveLength(4);
    expect(summary.groups[0]).toMatchObject({
      count: 2, meanMs: 200, p50Ms: 100, p95Ms: 300, foundryMs: 80,
      postCount: 1, meanPostMs: 150, p95PostMs: 150,
    });
    expect(summary.groups[1]).toMatchObject({ postCount: 0, meanPostMs: null, p95PostMs: null });
    expect(summary.latestAt).toBe(createdAt.toISOString());
  });
  it("rejects accidental content fields and invalid telemetry values", () => {
    const log = { modelName: "azure-foundry:test", operation: "automation_router_starter", starterTiming: base };
    expect(insertAiUsageLogSchema.safeParse(log).success).toBe(true);
    for (const field of ["prompt", "output", "guide", "error", "inputHash"])
      expect(insertAiUsageLogSchema.safeParse({ ...log, starterTiming: { ...base, [field]: "private" } }).success).toBe(false);
    expect(insertAiUsageLogSchema.safeParse({ ...log, starterTiming: { ...base, totalMs: -1 } }).success).toBe(false);
  });
});
