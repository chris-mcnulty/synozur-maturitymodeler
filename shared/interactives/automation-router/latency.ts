/** Content-free telemetry. Never add request, guide, output, or error text here. */
export interface StarterTiming {
  version: 1;
  cache: "hit" | "miss" | "unchecked";
  outcome: "ready" | "blocked" | "failed";
  totalMs: number;
  /** Cached POST start to response finish; absent on background generation. */
  postMs?: number;
  preparationMs: number;
  foundryMs: number;
  validationMs: number;
  persistenceMs: number;
  retryWaitMs: number;
  attempts: number;
  providerAttempts: number;
}

export function summarizeStarterTimings(rows: { timing: StarterTiming; createdAt: Date }[]) {
  const groups = new Map<string, StarterTiming[]>();
  for (const { timing } of rows) {
    const key = `${timing.cache}:${timing.outcome}`;
    const group = groups.get(key);
    if (group) group.push(timing);
    else groups.set(key, [timing]);
  }
  return {
    windowDays: 30, sampleLimit: 1000, sampledRuns: rows.length,
    latestAt: rows[0]?.createdAt.toISOString() ?? null,
    groups: [...groups.values()].map((runs) => {
      const sorted = runs.map((r) => r.totalMs).sort((a, b) => a - b);
      const mean = (key: keyof StarterTiming) =>
        Math.round(runs.reduce((sum, r) => sum + Number(r[key]), 0) / runs.length * 100) / 100;
      const percentile = (p: number) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
      const posts = runs.flatMap((r) => r.postMs === undefined ? [] : [r.postMs]).sort((a, b) => a - b);
      return {
        cache: runs[0].cache, outcome: runs[0].outcome, count: runs.length,
        meanMs: mean("totalMs"), p50Ms: percentile(.5), p95Ms: percentile(.95),
        preparationMs: mean("preparationMs"), foundryMs: mean("foundryMs"),
        validationMs: mean("validationMs"), persistenceMs: mean("persistenceMs"),
        retryWaitMs: mean("retryWaitMs"), meanAttempts: mean("attempts"),
        meanProviderAttempts: mean("providerAttempts"),
        postCount: posts.length,
        meanPostMs: posts.length ? Math.round(posts.reduce((sum, ms) => sum + ms, 0) / posts.length * 100) / 100 : null,
        p95PostMs: posts.length ? posts[Math.max(0, Math.ceil(posts.length * .95) - 1)] : null,
      };
    }),
  };
}
