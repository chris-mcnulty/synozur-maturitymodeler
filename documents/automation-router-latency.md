# Automation Router starter latency

## Measurements

Before resumable background jobs were merged, development probes on 2026-11-04 used a fictional weekly-update request, the
complete checked-in grounding guide, the configured Foundry model (no override
or downgrade), and the normal validation and save path. The temporary request,
plan and guide were removed afterward; only content-free usage timings remain.

| Observed run | Total | Preparation | Foundry | Validation | Persistence |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before duplicate-read optimization, new | 8,211.03 ms | 25.52 ms | 8,155.71 ms | 1.30 ms | 27.88 ms |
| Before, cached | 9.28 ms | 9.27 ms | 0 ms | 0 ms | 0 ms |
| After duplicate-read optimization, new | 8,992.47 ms | 26.19 ms | 8,939.86 ms | 1.47 ms | 24.38 ms |
| After, cached | 4.50 ms | 4.48 ms | 0 ms | 0 ms | 0 ms |

Each new run used one generation attempt and one Foundry HTTP request, with no
backoff. Foundry accounted for over 99% of both new-generation service times.
These are individual observations, **not evidence of an overall generation
speedup**. The second Foundry call took longer. Cached lookup was faster in this
small sample; more observations are required for reliable comparisons.

The original read-only preparation probe returned 45, 8, 9, 7 and 8 ms, but the
fork had no active guide at that point. Those are not end-to-end timings and
should not be compared directly to grounded-generation preparation.

## Changes justified by the trace

- Reuse one input derivation and one guide read during preparation, instead of
  re-entering the status-reading path.
- Fetch independent final item/guide freshness reads in parallel. Resolve the
  guide before selecting a matching plan so returning to an older revision
  correctly reuses its saved plan; reuse the fetched guide in job polling.
- Keep persistence outside the model-output retry loop: a database failure
  must not buy another complete model generation.
- Preserve the Foundry-only provider choice, configured model, full guide,
  output token budget, two output-validation attempts, provider retry policy,
  provenance checks, governance checks and stale-write rejection.

## Operational interpretation

Global admins can open **Admin → AI Usage → Automation Router · Starter latency**.
The summary covers the newest 1,000 measured attempts within 30 days, separating
cache hits, cache misses and attempts blocked before the cache check, and
separating ready, blocked and failed outcomes. Historical logs without phase
timing are excluded. An empty window is reported as empty, not estimated.

Phase values are arithmetic means; p50/p95 use nearest-rank total latency.
Foundry time includes HTTP retries and backoff; retry-wait time is a subset,
not an additional phase. Generation attempts and HTTP attempts are distinct.
Total service time includes plan lookup and persistence/freshness checks, but
excludes route authentication, initial owned-item lookup, the best-effort usage
log write, and network delivery. It is not a client-side completion guarantee.
Cached HTTP POST mean/p95 and their own sample count are reported separately, from
handler entry after authentication through server response finish, including
the initial owned-item lookup and response serialization. New plans now run as
resumable background jobs; their service phase timings measure generation,
while the initial HTTP 202 only accepts the job. The latter is logged separately
as acceptance timing, never represented as completed-generation latency.
Background observations show “Background job”; direct probes and older cached
observations have no HTTP measurement and show “Not measured”, never a fabricated
zero. Client network delivery is outside this server timer.
Cached usage logging starts after response finish; background generation logs
after its service work finishes. Neither awaits the insert. An indefinitely
stalled telemetry writer cannot delay cached responses or job completion.
In the original synchronous regression test with real database lookups but mocked Foundry, an
indefinitely pending usage write still allowed a new-plan POST to finish in
81.20 ms server-side (86.67 ms observed by the HTTP client), and a cached POST
in 5.78 ms server-side (10.80 ms client-observed). The respective measured
service phases totaled 78.13 and 3.22 ms. A blocked POST also completed while
its usage write remained pending. These are **correctness-test observations**,
not real Foundry performance samples, and are not stored in admin history.
The merged regression test checks that queued jobs still reach a terminal state
and cached POSTs still finish while usage writes remain indefinitely pending.
Usage records for cached results have zero estimated cost; new attempts have
unknown cost rather than an invented one-cent charge.

The timing JSON contains only the allowlisted numeric stages, counts, version
and cache/outcome enums. It never contains request text, starter output, guide
content, hashes, raw errors or source URLs. Existing usage-log user association
is retained; the summary API returns only aggregates. Provider error bodies
and Router guide/starter response bodies are excluded from console logs.

## Reproducing in an isolated development fork

- Apply the additive `0013_starter_latency.sql` migration, or the existing
  post-merge schema push. No production data changes are required.
- `npx tsx scripts/measure-router-starter.ts` runs the read-only preparation probe.
- `npx tsx scripts/measure-router-starter.ts --generate` runs a real Foundry
  generation and cache reuse. This incurs normal model usage. If no guide is
  active, it temporarily uses the full checked-in guide. Do not run alongside
  guide-activation tests or active users; a changed guide correctly rejects the
  save. Cleanup deletes only the request and guide created by the probe.
- Mocked-provider tests intercept usage writes so artificial timings never
  enter the observed admin history.
